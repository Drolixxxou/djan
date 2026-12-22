// Mode démo (développement uniquement) : http://localhost:5173/?demo
//  ?demo&nouveau : inscription depuis le début   ?demo&enfant : enfant en attente
//  ?demo&sansage : ancien compte sans âge
//  ?demo&parent  : parent qui reçoit une demande ?demo&alerte : alerte reçue
// Remplace Supabase par des données fictives en mémoire. Rien ne part sur
// internet : aucune connexion, aucune vraie alerte. Recharger remet à zéro.
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { APP_NAME } from "../config";

type Row = Record<string, any>;
type Handler = (payload: { eventType: string; new: Row }) => void;

const ME = "demo-moi";
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export const isDemo = () => new URLSearchParams(window.location.search).has("demo");

export function createDemoClient(): SupabaseClient {
  document.title = `${APP_NAME} (démo)`;

  const db: Record<string, Row[]> = {
    profiles: [
      { id: ME, display_name: "Alex", trigger_mode: "long_press", world_enabled: false },
      { id: "demo-1", display_name: "Maman", trigger_mode: "long_press", world_enabled: false },
      { id: "demo-2", display_name: "Papa", trigger_mode: "slide", world_enabled: false },
      { id: "demo-3", display_name: "Léa", trigger_mode: "double_tap", world_enabled: false },
      { id: "demo-4", display_name: "Karim", trigger_mode: "single_tap", world_enabled: false },
    ],
    groups: [
      { id: "demo-famille", name: "Famille", kind: "private", invite_code: "DEMO2345", created_at: ago(90_000) },
      { id: "demo-potes", name: "Les potes", kind: "private", invite_code: "DEMO6789", created_at: ago(40_000) },
    ],
    memberships: [
      { group_id: "demo-famille", user_id: ME, role: "owner" },
      { group_id: "demo-famille", user_id: "demo-1", role: "admin" },
      { group_id: "demo-famille", user_id: "demo-2", role: "member" },
      { group_id: "demo-famille", user_id: "demo-3", role: "member" },
      { group_id: "demo-potes", user_id: "demo-4", role: "owner" },
      { group_id: "demo-potes", user_id: ME, role: "member" },
    ],
    join_requests: [
      { id: "demo-req", group_id: "demo-famille", user_id: "demo-4", status: "pending", created_at: ago(20) },
    ],
    alerts: [
      { id: "demo-old", sender_id: "demo-3", group_id: "demo-famille", scope: "group", status: "ended",
        created_at: ago(2900), cancel_deadline: ago(2899), ended_at: ago(2880),
        lat: 48.8566, lng: 2.3522, accuracy: 12, position_at: ago(2881), battery: 64 },
    ],
    alert_responses: [
      { alert_id: "demo-old", user_id: "demo-1", status: "coming", updated_at: ago(2898) },
    ],
  };

  const flag = (name: string) => new URLSearchParams(window.location.search).has(name);
  const isNewcomer = flag("nouveau");
  // Âge et accord parental : mêmes règles que la base, en plus simple.
  const me: { age: number | null; consent: string | null; parentEmail: string | null } = isNewcomer
    ? { age: null, consent: null, parentEmail: null }
    : flag("enfant") ? { age: 12, consent: "pending", parentEmail: "maman@exemple.fr" }
    : { age: flag("sansage") ? null : 41, consent: null, parentEmail: null };
  const requests: Row[] = flag("parent")
    ? [{ id: "demo-accord", child_name: "Léa", child_email: "lea@exemple.fr", child_age: 12, created_at: ago(5) }] : [];
  let myChildren: Row[] = isNewcomer || flag("enfant") ? []
    : [{ child_id: "demo-tom", name: "Tom", age: 9, since: ago(9000), can_manage: true }];
  if (isNewcomer || flag("enfant")) db.memberships = db.memberships.filter((m) => m.user_id !== ME);
  if (isNewcomer) Object.assign(db.profiles[0], { display_name: "", trigger_mode: null });

  const session = { access_token: "demo", refresh_token: "demo", token_type: "bearer", expires_in: 3600,
    user: { id: ME, email: "alex@exemple.fr" } } as unknown as Session;

  const handlers: { table: string; fn: Handler }[] = [];
  const notify = (table: string, eventType: string, row: Row) =>
    handlers.filter((h) => h.table === table).forEach((h) => h.fn({ eventType, new: { ...row } }));

  const withJoins = (table: string, cols: string, row: Row): Row => {
    if (table !== "memberships" || !cols.includes("groups(")) return { ...row };
    const group = db.groups.find((g) => g.id === row.group_id);
    const count = db.memberships.filter((m) => m.group_id === row.group_id).length;
    return { ...row, groups: group ? { ...group, memberships: [{ count }] } : null };
  };

  function from(table: string) {
    const tests: ((r: Row) => boolean)[] = [];
    let action: "select" | "update" | "delete" = "select";
    let cols = "";
    let patch: Row = {};
    let sort: { col: string; asc: boolean } | null = null;
    let max = Infinity;
    let single = false;

    const run = () => {
      const match = (r: Row) => tests.every((t) => t(r));
      const hits = db[table].filter(match);
      if (action === "update") { hits.forEach((r) => Object.assign(r, patch)); return { data: null, error: null }; }
      if (action === "delete") {
        db[table] = db[table].filter((r) => !match(r));
        hits.forEach((r) => notify(table, "DELETE", r));
        return { data: null, error: null };
      }
      if (sort) {
        const { col, asc } = sort;
        hits.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (asc ? 1 : -1));
      }
      const rows = hits.slice(0, max).map((r) => withJoins(table, cols, r));
      return { data: single ? rows[0] ?? null : rows, error: null };
    };

    const query = {
      select(c: string) { cols = c; return query; },
      update(p: Row) { action = "update"; patch = p; return query; },
      delete() { action = "delete"; return query; },
      eq(col: string, v: unknown) { tests.push((r) => r[col] === v); return query; },
      in(col: string, v: unknown[]) { tests.push((r) => v.includes(r[col])); return query; },
      gte(col: string, v: string) { tests.push((r) => r[col] >= v); return query; },
      order(col: string, o?: { ascending?: boolean }) { sort = { col, asc: o?.ascending ?? true }; return query; },
      limit(n: number) { max = n; return query; },
      maybeSingle() { single = true; return query; },
      then(ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) {
        return Promise.resolve().then(run).then(ok, ko);
      },
    };
    return query;
  }

  function closeAlert(id: string, status: "cancelled" | "ended") {
    const a = db.alerts.find((x) => x.id === id);
    if (!a) return;
    Object.assign(a, { status, ended_at: ago(0) });
    notify("alerts", "UPDATE", a);
  }

  function respond(alertId: string, userId: string, status: string) {
    db.alert_responses = db.alert_responses.filter((r) => !(r.alert_id === alertId && r.user_id === userId));
    const r = { alert_id: alertId, user_id: userId, status, updated_at: ago(0) };
    db.alert_responses.push(r);
    notify("alert_responses", "INSERT", r);
  }

  const procedures: Record<string, (p: Row) => unknown> = {
    create_group: ({ p_name }) => {
      const g = { id: `demo-${Date.now()}`, name: p_name, kind: "private", invite_code: "DEMO0000", created_at: ago(0) };
      db.groups.push(g);
      db.memberships.push({ group_id: g.id, user_id: ME, role: "owner" });
      return g;
    },
    request_join: () => ({ request_id: "demo-join", group_name: "Groupe de démo", status: "pending" }),
    decide_join: ({ p_request, p_approve }) => {
      const r = db.join_requests.find((x) => x.id === p_request);
      if (!r) return null;
      r.status = p_approve ? "approved" : "refused";
      if (p_approve) db.memberships.push({ group_id: r.group_id, user_id: r.user_id, role: "member" });
      notify("join_requests", "UPDATE", r);
      return null;
    },
    set_member_role: ({ p_group, p_user, p_role }) => {
      const m = db.memberships.find((x) => x.group_id === p_group && x.user_id === p_user);
      if (m) m.role = p_role;
      return null;
    },
    regenerate_invite_code: ({ p_group }) => {
      const code = `DEMO${Math.floor(1000 + Math.random() * 9000)}`;
      const g = db.groups.find((x) => x.id === p_group);
      if (g) g.invite_code = code;
      return code;
    },
    delete_group: ({ p_group }) => {
      db.groups = db.groups.filter((g) => g.id !== p_group);
      db.memberships = db.memberships.filter((m) => m.group_id !== p_group);
      return null;
    },
    trigger_alert: ({ p_group, p_lat, p_lng, p_accuracy, p_battery }) => {
      const a = { id: `demo-alerte-${Date.now()}`, sender_id: ME, group_id: p_group, scope: "group", status: "active",
        created_at: ago(0), cancel_deadline: new Date(Date.now() + 10_000).toISOString(), ended_at: null,
        lat: p_lat ?? 48.8566, lng: p_lng ?? 2.3522, accuracy: p_accuracy ?? 15, position_at: ago(0), battery: p_battery };
      db.alerts.push(a);
      notify("alerts", "INSERT", a);
      // Un proche fictif répond, pour voir l'écran d'alerte s'animer.
      window.setTimeout(() => { if (a.status === "active") respond(a.id, "demo-1", "coming"); }, 13_000);
      return { ...a };
    },
    update_alert_position: ({ p_alert, p_lat, p_lng, p_accuracy, p_battery }) => {
      const a = db.alerts.find((x) => x.id === p_alert);
      if (!a) return null;
      Object.assign(a, { lat: p_lat, lng: p_lng, accuracy: p_accuracy, battery: p_battery, position_at: ago(0) });
      notify("alerts", "UPDATE", a);
      return null;
    },
    cancel_alert: ({ p_alert }) => { closeAlert(p_alert, "cancelled"); return null; },
    end_alert: ({ p_alert }) => { closeAlert(p_alert, "ended"); return null; },
    respond_alert: ({ p_alert, p_status }) => { respond(p_alert, ME, p_status); return null; },
    save_push_subscription: () => null,
    delete_my_account: () => null,
    age_status: () => {
      const child = me.age !== null && me.age < 15 && me.consent !== "approved";
      return { age: me.age, status: me.age === null ? "unknown" : child ? me.consent ?? "none" : "ok",
        blocked: child, parent_email: me.consent === "pending" ? me.parentEmail : null };
    },
    declare_age: ({ p_age }) => { me.age = p_age; return null; },
    request_parent_consent: ({ p_email, p_name }) => {
      Object.assign(me, { consent: "pending", parentEmail: p_email });
      if (p_name) db.profiles[0].display_name = p_name;
      return null;
    },
    pending_consents: () => [...requests],
    decide_consent: ({ p_id, p_approve }) => {
      const [r] = requests.splice(requests.findIndex((x) => x.id === p_id), 1);
      if (p_approve) myChildren.push({ child_id: r.id, name: r.child_name, age: r.child_age, since: ago(0), can_manage: true });
      return null;
    },
    my_children: () => [...myChildren],
    add_child: () => "DEMO4567",
    new_child_code: () => "DEMO8910",
    delete_child: ({ p_child }) => { myChildren = myChildren.filter((c) => c.child_id !== p_child); return null; },
  };

  // « ?demo&alerte » : un proche fictif lance une alerte, pour voir l'écran de réception.
  if (new URLSearchParams(window.location.search).has("alerte")) {
    window.setTimeout(() => {
      const a = { id: "demo-recue", sender_id: "demo-1", group_id: "demo-famille", scope: "group", status: "active",
        created_at: ago(0), cancel_deadline: ago(0), ended_at: null, lat: 48.8566, lng: 2.3522, accuracy: 12,
        position_at: ago(0), battery: 64 };
      db.alerts.push(a);
      notify("alerts", "INSERT", a);
    }, 2500);
  }

  // « ?demo&efface » : le compte n'existe plus sur le serveur ; « ?demo&panne » : le serveur ne répond pas.
  const query = new URLSearchParams(window.location.search);
  if (query.has("efface") || query.has("panne")) db.profiles = [];

  let onAuth: ((event: string, s: Session | null) => void) | null = null;

  const client = {
    from,
    rpc: async (name: string, params: Row) => {
      const fn = procedures[name];
      return fn ? { data: fn(params), error: null } : { data: null, error: new Error(`Démo : ${name} non simulé`) };
    },
    functions: {
      invoke: async (name: string, o?: { body?: Row }) => {
        if (name !== "child-login") return { data: { sent: 0, failed: 0 }, error: null };
        if (o?.body?.code !== "DEMO4567") return { data: { error: "invalid_child_code" }, error: null };
        Object.assign(me, { age: 9, consent: "approved" });
        db.profiles[0].display_name = "Tom";
        return { data: { token_hash: "demo" }, error: null };
      },
    },
    auth: {
      getSession: async () => ({ data: { session: isNewcomer ? null : session }, error: null }),
      onAuthStateChange: (cb: typeof onAuth) => {
        onAuth = cb;
        return { data: { subscription: { unsubscribe: () => { if (onAuth === cb) onAuth = null; } } } };
      },
      getUser: async () => ({ data: { user: null }, error: query.has("efface") ? { code: "user_not_found" } : { code: "unexpected_failure" } }),
      signInWithOtp: async () => ({ data: {}, error: null }),
      verifyOtp: async () => { onAuth?.("SIGNED_IN", session); return { data: { session }, error: null }; },
      signOut: async () => { onAuth?.("SIGNED_OUT", null); return { error: null }; },
    },
    channel: () => {
      const own: typeof handlers = [];
      const channel = {
        own,
        on: (_type: string, filter: { table: string }, fn: Handler) => { own.push({ table: filter.table, fn }); return channel; },
        subscribe: () => { handlers.push(...own); return channel; },
      };
      return channel;
    },
    removeChannel: async (c: { own: typeof handlers }) => {
      for (const h of c.own) { const i = handlers.indexOf(h); if (i >= 0) handlers.splice(i, 1); }
    },
  };
  return client as unknown as SupabaseClient;
}
