import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ALERT_MAX_AGE_MS } from "../config";
import { leaveIfAccountGone } from "./account";
import * as api from "./api";
import { emit } from "./live";
import { refreshPushSubscription } from "./push";
import { takeSignup } from "./signup";
import { supabase } from "./supabase";
import type { AgeStatus, Alert, AlertResponse, Group, PendingConsent, Profile } from "./types";

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "success" | "error";
}

interface AppState {
  session: Session;
  userId: string;
  email: string;
  profile: Profile | null;
  profileLoaded: boolean;
  /** null : pas encore connu, ou serveur injoignable (on ne bloque alors rien). */
  age: AgeStatus | null;
  ageLoaded: boolean;
  /** Enfants qui attendent mon accord. */
  consents: PendingConsent[];
  refreshAge: () => Promise<void>;
  groups: Group[];
  groupsLoaded: boolean;
  pendingCounts: Record<string, number>;
  activeAlerts: Alert[];
  /** null : pas encore vérifié ; false : la dernière vérification a échoué. */
  alertsOk: boolean | null;
  names: Record<string, string>;
  selectedGroupId: string | null;
  setSelectedGroupId: (id: string) => void;
  refreshProfile: () => Promise<void>;
  setProfile: (p: Profile) => void;
  refreshGroups: () => Promise<void>;
  refreshAlerts: () => Promise<void>;
  ensureNames: (ids: string[]) => Promise<void>;
  toast: (text: string, kind?: Toast["kind"]) => void;
  toasts: Toast[];
  incoming: Alert | null;
  clearIncoming: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp hors du fournisseur");
  return v;
}

const SELECTED_KEY = "tocsin-selected-group";

export function AppProvider({ session, children }: { session: Session; children: ReactNode }) {
  const userId = session.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [age, setAge] = useState<AgeStatus | null>(null);
  const [ageLoaded, setAgeLoaded] = useState(false);
  const [consents, setConsents] = useState<PendingConsent[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [pendingCounts, setPendingCounts] = useState<Record<string, number>>({});
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertsOk, setAlertsOk] = useState<boolean | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [incoming, setIncoming] = useState<Alert | null>(null);
  const [selectedGroupId, setSelected] = useState<string | null>(() => localStorage.getItem(SELECTED_KEY));
  const namesRef = useRef(names);
  namesRef.current = names;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 5000 : 3200);
  }, []);

  const ensureNames = useCallback(async (ids: string[]) => {
    const missing = [...new Set(ids)].filter((id) => id && !(id in namesRef.current));
    if (missing.length === 0) return;
    try {
      const got = await api.fetchNames(missing);
      setNames((n) => ({ ...n, ...Object.fromEntries(missing.map((id) => [id, got[id] ?? ""])) }));
    } catch { /* hors ligne */ }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const p = await api.fetchProfile(userId);
      setProfile(p);
      if (p) setNames((n) => ({ ...n, [userId]: p.display_name }));
      else await leaveIfAccountGone();
    } catch (e) {
      toast(api.errorMessage(e), "error");
    } finally {
      setProfileLoaded(true);
    }
  }, [userId, toast]);

  const refreshAge = useCallback(async () => {
    const signup = takeSignup();
    try {
      if (signup) {
        try { await api.applySignup(signup); } catch (e) { toast(api.errorMessage(e), "error"); }
        await refreshProfile();
      }
      const a = await api.fetchAgeStatus();
      const c = await api.fetchPendingConsents();
      setAge(a);
      setConsents(c);
    } catch { /* hors ligne ou serveur pas à jour : ne jamais bloquer l'alerte pour ça */ } finally {
      setAgeLoaded(true);
    }
  }, [refreshProfile, toast]);

  const refreshGroups = useCallback(async () => {
    try {
      const g = await api.fetchGroups(userId);
      setGroups(g);
      const adminIds = g.filter((x) => x.role !== "member").map((x) => x.id);
      setPendingCounts(await api.countPendingForAdmin(adminIds));
    } catch (e) {
      toast(api.errorMessage(e), "error");
    } finally {
      setGroupsLoaded(true);
    }
  }, [userId, toast]);

  const refreshAlerts = useCallback(async () => {
    try {
      const since = new Date(Date.now() - ALERT_MAX_AGE_MS).toISOString();
      const a = await api.fetchActiveAlerts(since);
      setAlerts(a);
      setAlertsOk(true);
      ensureNames(a.map((x) => x.sender_id));
    } catch { setAlertsOk(false); /* hors ligne : on garde les alertes déjà connues */ }
  }, [ensureNames]);

  useEffect(() => {
    refreshProfile();
    refreshAge();
    refreshGroups();
    refreshAlerts();
    refreshPushSubscription();
  }, [refreshProfile, refreshAge, refreshGroups, refreshAlerts]);

  // Rafraîchit quand l'app revient au premier plan (au cas où un événement a été manqué)
  useEffect(() => {
    const checkAccount = async () => {
      try { if (!(await api.fetchProfile(userId))) await leaveIfAccountGone(); } catch { /* hors ligne */ }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") { checkAccount(); refreshAlerts(); refreshGroups(); refreshAge(); }
    };
    document.addEventListener("visibilitychange", onVisible);
    const onOffline = () => setAlertsOk(false);
    window.addEventListener("online", onVisible);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [userId, refreshAlerts, refreshGroups, refreshAge]);

  // Temps réel : alertes, réponses, demandes d'adhésion, membres
  useEffect(() => {
    const channel = supabase
      .channel(`djan-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "alerts" }, (payload) => {
        const a = (payload.new ?? {}) as Alert;
        if (!a.id) return;
        emit("alert", a);
        setAlerts((list) => {
          const others = list.filter((x) => x.id !== a.id);
          return a.status === "active" ? [a, ...others] : others;
        });
        if (payload.eventType === "INSERT" && a.sender_id !== userId && a.status === "active") {
          ensureNames([a.sender_id]);
          setIncoming(a);
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "alert_responses" }, (payload) => {
        const r = payload.new as AlertResponse;
        if (!r?.alert_id) return;
        ensureNames([r.user_id]);
        emit("response", r);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "join_requests" }, () => {
        refreshGroups();
        emit("groups", undefined);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "memberships" }, () => {
        refreshGroups();
        emit("groups", undefined);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, ensureNames, refreshGroups]);

  const setSelectedGroupId = useCallback((id: string) => {
    setSelected(id);
    localStorage.setItem(SELECTED_KEY, id);
  }, []);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status === "active" && Date.now() - new Date(a.created_at).getTime() < ALERT_MAX_AGE_MS),
    [alerts],
  );

  const value: AppState = {
    session,
    userId,
    email: session.user.email ?? "",
    profile,
    profileLoaded,
    age,
    ageLoaded,
    consents,
    refreshAge,
    groups,
    groupsLoaded,
    pendingCounts,
    activeAlerts,
    alertsOk,
    names,
    selectedGroupId: groups.some((g) => g.id === selectedGroupId) ? selectedGroupId : groups[0]?.id ?? null,
    setSelectedGroupId,
    refreshProfile,
    setProfile: (p) => { setProfile(p); setNames((n) => ({ ...n, [userId]: p.display_name })); },
    refreshGroups,
    refreshAlerts,
    ensureNames,
    toast,
    toasts,
    incoming,
    clearIncoming: () => setIncoming(null),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
