import type { Session } from "@supabase/supabase-js";
import { APP_NAME } from "./config";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./components/AlertSymbol";
import { BottomNav } from "./components/BottomNav";
import { Toasts } from "./components/ui";
import * as api from "./lib/api";
import { desktop } from "./lib/desktop";
import { displayName } from "./lib/format";
import { batteryLevel, watchPosition } from "./lib/geo";
import { navigate, useRoute } from "./lib/router";
import { startSiren, unlockAudio } from "./lib/siren";
import { AppProvider, useApp } from "./lib/store";
import { supabase } from "./lib/supabase";
import { useAutoUpdate } from "./lib/update";
import { AgeScreen } from "./screens/AgeScreen";
import { AlertScreen } from "./screens/AlertScreen";
import { AuthScreen } from "./screens/AuthScreen";
import { ChildrenScreen, ConsentGate } from "./screens/ChildrenScreen";
import { GroupDetail } from "./screens/GroupDetail";
import { GroupsScreen } from "./screens/GroupsScreen";
import { HistoryScreen } from "./screens/HistoryScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { LegalScreen } from "./screens/LegalScreen";
import { Onboarding } from "./screens/Onboarding";
import { SettingsScreen } from "./screens/SettingsScreen";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const route = useRoute();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  // Débloque le son au premier appui (sinon la sirène serait muette)
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { passive: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  if (!ready) return <Splash />;
  if (!session) {
    return route.name === "legal"
      ? <main className="main"><LegalScreen section={route.section} back="/" /></main>
      : <AuthScreen forParent={route.name === "children"} />;
  }
  return (
    <AppProvider key={session.user.id} session={session}>
      <Shell />
    </AppProvider>
  );
}

function Splash() {
  return (
    <div className="splash">
      <Logo size={110} />
      <span>{APP_NAME}</span>
    </div>
  );
}

function Shell() {
  const { profile, profileLoaded, age, ageLoaded, consents, toasts, activeAlerts } = useApp();
  const [consentLater, setConsentLater] = useState(false);
  const route = useRoute();
  useIncomingAlerts();
  useSenderTracking();
  useServiceWorkerMessages();
  useAutoUpdate(activeAlerts.length > 0);

  const isNew = !profile?.display_name || !profile.trigger_mode;
  // Compte déjà en service : on affiche l'accueil sans attendre l'âge, pour garder l'alerte à portée de main.
  if (!profileLoaded || (isNew && !ageLoaded)) return <Splash />;

  let gate = null;
  if (age?.blocked || (isNew && age?.status === "unknown")) gate = <AgeScreen gate />;
  else if (isNew && consents.length > 0 && (age?.age ?? 0) >= 18 && !consentLater) gate = <ConsentGate onLater={() => setConsentLater(true)} />;
  else if (isNew) gate = <Onboarding />;
  if (gate && route.name === "legal") gate = <main className="main"><LegalScreen section={route.section} back="/" /></main>;
  if (gate) return <>{gate}{toasts.length > 0 && <Toasts />}</>;

  let screen;
  switch (route.name) {
    case "groups": screen = <GroupsScreen />; break;
    case "group": screen = <GroupDetail id={route.id} />; break;
    case "history": screen = <HistoryScreen />; break;
    case "settings": screen = <SettingsScreen />; break;
    case "age": screen = <AgeScreen />; break;
    case "children": screen = <ChildrenScreen />; break;
    case "alert": screen = <AlertScreen key={route.id} id={route.id} />; break;
    case "legal": screen = <LegalScreen section={route.section} back="/settings" />; break;
    default: screen = <HomeScreen />;
  }

  return (
    <div className={`app ${route.name === "alert" ? "on-alert" : ""}`}>
      <main className="main">{screen}</main>
      <BottomNav route={route} />
      <Toasts />
    </div>
  );
}

/** Une alerte d'un proche arrive pendant que l'app est ouverte : sirène + écran d'alerte. */
function useIncomingAlerts() {
  const { incoming, clearIncoming, names, groups } = useApp();
  useEffect(() => {
    if (!incoming) return;
    const name = displayName(names[incoming.sender_id]);
    const group = groups.find((g) => g.id === incoming.group_id)?.name ?? "ton groupe";
    startSiren();
    navigate(`/alert/${incoming.id}`);
    if (desktop) {
      desktop.notify(`🚨 ALERTE · ${group}`, `${name} a besoin d'aide ! Ouvre l'alerte, préviens les secours et ne te mets pas en danger.`,
        `#/alert/${incoming.id}`, true);
      desktop.attention();
    }
    clearIncoming();
  }, [incoming, clearIncoming, names, groups]);
}

/** Pendant MON alerte : suivi GPS en direct, écran maintenu allumé. */
function useSenderTracking() {
  const { activeAlerts, userId } = useApp();
  const mine = activeAlerts.find((a) => a.sender_id === userId && a.status === "active");
  const alertId = mine?.id;
  const last = useRef<{ at: number; lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!alertId) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const requestWake = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        wakeLock = (await nav.wakeLock?.request("screen")) ?? null;
      } catch { /* non supporté */ }
    };
    requestWake();
    const onVisible = () => { if (document.visibilityState === "visible") requestWake(); };
    document.addEventListener("visibilitychange", onVisible);

    let battery: number | null = null;
    batteryLevel().then((b) => { battery = b; });

    const stop = watchPosition((p) => {
      const prev = last.current;
      const moved = prev ? Math.hypot(p.lat - prev.lat, p.lng - prev.lng) * 111000 : Infinity;
      const elapsed = prev ? Date.now() - prev.at : Infinity;
      // Économie de batterie : toutes les 5 s si on bouge, toutes les 30 s sinon
      if (elapsed < 5000 || (moved < 15 && elapsed < 30000)) return;
      last.current = { at: Date.now(), lat: p.lat, lng: p.lng };
      api.updateAlertPosition(alertId, p.lat, p.lng, p.accuracy, battery).catch(() => {
        last.current = null; // on réessaiera au prochain point
      });
    });

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
      wakeLock?.release().catch(() => {});
      last.current = null;
    };
  }, [alertId]);
}

/** Clic sur une notification : le service worker demande d'ouvrir la bonne page. */
function useServiceWorkerMessages() {
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string };
      if (d?.type === "navigate" && d.url) {
        const hash = d.url.includes("#") ? d.url.slice(d.url.indexOf("#")) : "#/";
        navigate(hash);
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    const offDesktop = desktop?.onNavigate((r) => navigate(r));
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMsg);
      offDesktop?.();
    };
  }, []);
}
