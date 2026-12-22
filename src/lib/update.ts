import { useEffect, useRef } from "react";
import { desktop, isDesktop } from "./desktop";

// Mise à jour automatique du site et de l'app installée sur téléphone : chaque
// publication écrit un numéro dans version.json. S'il a changé, on recharge,
// mais jamais pendant une alerte, une saisie ou une fenêtre ouverte.
// L'app PC se met à jour toute seule (electron/main.cjs).
const CHECK_MS = 10 * 60_000;
const IDLE_MS = 60_000;
const TRIED_KEY = "djan-maj";
const RETRY_MS = 15 * 60_000;

async function latestBuild(): Promise<string | null> {
  try {
    const res = await fetch("./version.json", { cache: "no-store" });
    const build = res.ok ? ((await res.json()) as { build?: unknown }).build : null;
    return typeof build === "string" ? build : null;
  } catch {
    return null; // hors ligne
  }
}

/** Le serveur peut garder l'ancienne page quelques minutes : on ne recharge pas en boucle. */
function triedRecently(build: string) {
  const [last, at] = (sessionStorage.getItem(TRIED_KEY) ?? "").split("|");
  return last === build && Date.now() - Number(at) < RETRY_MS;
}

const busyScreen = () =>
  !!document.querySelector(".alert-screen, .auth, .onboarding, [role=dialog]") ||
  !!document.activeElement?.matches("input, textarea, select");

/** « alerting » : une alerte est en cours, la mienne ou celle d'un proche. */
export function useAutoUpdate(alerting: boolean) {
  const busy = useRef(alerting);
  busy.current = alerting;

  useEffect(() => { desktop?.setBusy?.(alerting); }, [alerting]);

  useEffect(() => {
    if (isDesktop() || import.meta.env.DEV) return;
    let next: string | null = null;
    let lastTouch = 0; // à l'ouverture et au retour dans l'appli, on peut recharger tout de suite
    const touched = () => { lastTouch = Date.now(); };

    const apply = () => {
      if (!next || busy.current || busyScreen() || triedRecently(next)) return;
      if (document.visibilityState === "visible" && Date.now() - lastTouch < IDLE_MS) return;
      sessionStorage.setItem(TRIED_KEY, `${next}|${Date.now()}`);
      window.location.reload();
    };
    const check = async () => {
      const build = await latestBuild();
      if (build) next = build === __BUILD_ID__ ? null : build;
      apply();
    };
    const onVisible = () => { lastTouch = 0; if (document.visibilityState === "visible") check(); else apply(); };

    check();
    const polling = window.setInterval(check, CHECK_MS);
    const waiting = window.setInterval(apply, 15_000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", touched, { passive: true });
    window.addEventListener("keydown", touched);
    return () => {
      window.clearInterval(polling);
      window.clearInterval(waiting);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", touched);
      window.removeEventListener("keydown", touched);
    };
  }, []);
}
