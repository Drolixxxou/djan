import { CONSENT_VERSION } from "../config";
import type { Signup } from "./signup";
import { supabase } from "./supabase";
import type { AgeStatus, Alert, AlertResponse, Child, Group, JoinRequest, Member, PendingConsent, Profile, Role, TriggerMode } from "./types";

const ERRORS: Record<string, string> = {
  not_authenticated: "Tu dois être connecté.",
  invalid_code: "Ce code d'invitation n'existe pas.",
  already_member: "Tu fais déjà partie de ce groupe.",
  rate_limited: "Trop de tentatives. Réessaie plus tard.",
  forbidden: "Tu n'as pas les droits pour faire ça.",
  already_decided: "Cette demande a déjà été traitée.",
  invalid_role: "Rôle invalide.",
  not_found: "Introuvable.",
  too_late: "Trop tard pour annuler : termine l'alerte à la place.",
  active_alert: "Termine d'abord ton alerte en cours, puis réessaie.",
  too_many_groups: "Tu as atteint le nombre maximum de groupes.",
  parent_required: "Il faut d'abord l'accord d'un parent.",
  invalid_age: "Cet âge n'est pas valide.",
  age_already_set: "Ton âge est déjà enregistré. S'il est faux, écris-nous (adresse dans les Mentions légales).",
  parents_must_agree: "Coche la case si tes parents sont d'accord.",
  invalid_email: "Adresse e-mail invalide.",
  own_email: "Mets l'adresse de ton parent, pas la tienne.",
  not_adult: "Seul un adulte peut donner cet accord.",
  not_child: "L'âge doit être entre 1 et 14 ans.",
  invalid_name: "Ce prénom n'est pas valide.",
  invalid_child_code: "Code incorrect ou expiré. Demande un nouveau code à ton parent.",
  "Failed to fetch": "Pas de connexion internet.",
};

export function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e
    ? String((e as { message: unknown }).message) : String(e);
  for (const key of Object.keys(ERRORS)) if (msg.includes(key)) return ERRORS[key];
  return msg || "Une erreur est survenue.";
}

function check<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

// ---------------- Profil ----------------
export async function fetchProfile(userId: string): Promise<Profile | null> {
  return check(await supabase.from("profiles")
    .select("id, display_name, trigger_mode, world_enabled").eq("id", userId).maybeSingle()) as Profile | null;
}

export async function updateProfile(userId: string, patch: Partial<Pick<Profile, "display_name" | "trigger_mode">>) {
  check(await supabase.from("profiles").update(patch).eq("id", userId));
}

/** Supprime définitivement le compte et toutes ses données. */
export async function deleteMyAccount() {
  check(await supabase.rpc("delete_my_account"));
}

// ---------------- Âge et accord parental ----------------
export async function fetchAgeStatus(): Promise<AgeStatus> {
  return check(await supabase.rpc("age_status")) as AgeStatus;
}

export async function declareAge(age: number) {
  check(await supabase.rpc("declare_age", { p_age: age }));
}

export async function requestParentConsent(email: string, name: string) {
  check(await supabase.rpc("request_parent_consent", { p_email: email, p_name: name, p_parents_agree: true }));
}

/** Envoie les réponses données avant l'inscription (âge, puis e-mail du parent). */
export async function applySignup(s: Signup) {
  // Compte existant : l'âge déjà enregistré reste le bon.
  if ((await fetchAgeStatus()).status === "unknown") await declareAge(s.age);
  if (s.parentEmail && (await fetchAgeStatus()).status === "none") await requestParentConsent(s.parentEmail, s.name ?? "");
}

export async function fetchPendingConsents(): Promise<PendingConsent[]> {
  return check(await supabase.rpc("pending_consents")) as PendingConsent[];
}

export async function decideConsent(id: string, approve: boolean) {
  check(await supabase.rpc("decide_consent", { p_id: id, p_approve: approve, p_version: CONSENT_VERSION }));
}

export async function fetchMyChildren(): Promise<Child[]> {
  return check(await supabase.rpc("my_children")) as Child[];
}

export async function addChild(name: string, age: number): Promise<string> {
  return check(await supabase.rpc("add_child", { p_name: name, p_age: age, p_version: CONSENT_VERSION }));
}

export async function newChildCode(childId: string): Promise<string> {
  return check(await supabase.rpc("new_child_code", { p_child: childId }));
}

export async function deleteChild(childId: string) {
  check(await supabase.rpc("delete_child", { p_child: childId }));
}

/** Connexion d'un enfant avec le code donné par son parent. */
export async function loginWithChildCode(code: string) {
  const { data, error } = await supabase.functions.invoke("child-login", { body: { code } });
  if (error) throw new Error("Connexion impossible pour le moment. Réessaie plus tard.");
  if (data.error) throw new Error(data.error);
  const { error: authError } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
  if (authError) throw authError;
}

// ---------------- Groupes ----------------
export async function fetchGroups(userId: string): Promise<Group[]> {
  const rows = check(await supabase.from("memberships")
    .select("role, groups(id, name, kind, invite_code, created_at, memberships(count))")
    .eq("user_id", userId)) as unknown as {
      role: Role;
      groups: { id: string; name: string; kind: "private" | "world"; invite_code: string; created_at: string;
        memberships: { count: number }[] } | null;
    }[];
  return rows.filter((r) => r.groups).map((r) => ({
    id: r.groups!.id,
    name: r.groups!.name,
    kind: r.groups!.kind,
    invite_code: r.groups!.invite_code,
    created_at: r.groups!.created_at,
    role: r.role,
    member_count: r.groups!.memberships?.[0]?.count ?? 1,
  })).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function createGroup(name: string) {
  return check(await supabase.rpc("create_group", { p_name: name }));
}

export async function requestJoin(code: string): Promise<{ request_id: string; group_name: string; status: string }> {
  return check(await supabase.rpc("request_join", { p_code: code }));
}

export async function decideJoin(requestId: string, approve: boolean) {
  check(await supabase.rpc("decide_join", { p_request: requestId, p_approve: approve }));
}

export async function setMemberRole(groupId: string, userId: string, role: "admin" | "member") {
  check(await supabase.rpc("set_member_role", { p_group: groupId, p_user: userId, p_role: role }));
}

export async function removeMember(groupId: string, userId: string) {
  check(await supabase.from("memberships").delete().eq("group_id", groupId).eq("user_id", userId));
}

export async function renameGroup(groupId: string, name: string) {
  check(await supabase.from("groups").update({ name: name.trim() }).eq("id", groupId));
}

export async function regenerateCode(groupId: string): Promise<string> {
  return check(await supabase.rpc("regenerate_invite_code", { p_group: groupId }));
}

export async function deleteGroup(groupId: string) {
  check(await supabase.rpc("delete_group", { p_group: groupId }));
}

export async function fetchMembers(groupId: string): Promise<Member[]> {
  const rows = check(await supabase.from("memberships")
    .select("user_id, role")
    .eq("group_id", groupId)) as { user_id: string; role: Role }[];
  const names = await fetchNames(rows.map((r) => r.user_id));
  const order: Record<Role, number> = { owner: 0, admin: 1, member: 2 };
  return rows.map((r) => ({ user_id: r.user_id, role: r.role, display_name: names[r.user_id] ?? "" }))
    .sort((a, b) => order[a.role] - order[b.role] || a.display_name.localeCompare(b.display_name));
}

export async function fetchPendingRequests(groupId: string): Promise<JoinRequest[]> {
  const rows = check(await supabase.from("join_requests")
    .select("id, group_id, user_id, status, created_at")
    .eq("group_id", groupId).eq("status", "pending").order("created_at")) as JoinRequest[];
  const names = await fetchNames(rows.map((r) => r.user_id));
  return rows.map((r) => ({ ...r, display_name: names[r.user_id] }));
}

export async function fetchMyRequests(userId: string): Promise<JoinRequest[]> {
  return check(await supabase.from("join_requests")
    .select("id, group_id, user_id, status, created_at")
    .eq("user_id", userId).eq("status", "pending").order("created_at", { ascending: false })) as JoinRequest[];
}

export async function countPendingForAdmin(groupIds: string[]): Promise<Record<string, number>> {
  if (groupIds.length === 0) return {};
  const rows = check(await supabase.from("join_requests")
    .select("group_id").in("group_id", groupIds).eq("status", "pending")) as { group_id: string }[];
  const out: Record<string, number> = {};
  for (const r of rows) out[r.group_id] = (out[r.group_id] ?? 0) + 1;
  return out;
}

export async function fetchNames(userIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (ids.length === 0) return {};
  const rows = check(await supabase.from("profiles").select("id, display_name").in("id", ids)) as
    { id: string; display_name: string }[];
  return Object.fromEntries(rows.map((r) => [r.id, r.display_name]));
}

// ---------------- Alertes ----------------
const ALERT_COLS = "id, sender_id, group_id, scope, status, created_at, cancel_deadline, ended_at, lat, lng, accuracy, position_at, battery";

export async function triggerAlert(groupId: string, pos?: { lat: number; lng: number; accuracy: number } | null,
  battery?: number | null): Promise<Alert> {
  return check(await supabase.rpc("trigger_alert", {
    p_group: groupId,
    p_lat: pos?.lat ?? null,
    p_lng: pos?.lng ?? null,
    p_accuracy: pos?.accuracy ?? null,
    p_battery: battery ?? null,
  })) as Alert;
}

export async function updateAlertPosition(alertId: string, lat: number, lng: number, accuracy: number,
  battery?: number | null) {
  check(await supabase.rpc("update_alert_position", {
    p_alert: alertId, p_lat: lat, p_lng: lng, p_accuracy: accuracy, p_battery: battery ?? null,
  }));
}

export async function cancelAlert(alertId: string) {
  check(await supabase.rpc("cancel_alert", { p_alert: alertId }));
}

export async function endAlert(alertId: string) {
  check(await supabase.rpc("end_alert", { p_alert: alertId }));
}

export async function respondAlert(alertId: string, status: "seen" | "coming") {
  check(await supabase.rpc("respond_alert", { p_alert: alertId, p_status: status }));
}

export async function fetchAlert(alertId: string): Promise<Alert | null> {
  return check(await supabase.from("alerts").select(ALERT_COLS).eq("id", alertId).maybeSingle()) as Alert | null;
}

export async function fetchRecentAlerts(limit = 50): Promise<Alert[]> {
  return check(await supabase.from("alerts").select(ALERT_COLS)
    .order("created_at", { ascending: false }).limit(limit)) as Alert[];
}

export async function fetchActiveAlerts(sinceIso: string): Promise<Alert[]> {
  return check(await supabase.from("alerts").select(ALERT_COLS)
    .eq("status", "active").gte("created_at", sinceIso)
    .order("created_at", { ascending: false })) as Alert[];
}

export async function fetchResponses(alertId: string): Promise<AlertResponse[]> {
  return check(await supabase.from("alert_responses")
    .select("alert_id, user_id, status, updated_at").eq("alert_id", alertId)) as AlertResponse[];
}

// ---------------- Notifications ----------------
export async function savePushSubscription(sub: PushSubscriptionJSON) {
  check(await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: sub.keys?.p256dh,
    p_auth: sub.keys?.auth,
    p_user_agent: navigator.userAgent,
  }));
}

export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabase.functions.invoke("send-push", { body: { type: "test" } });
  if (error) throw error;
  return data;
}

export type { TriggerMode };
