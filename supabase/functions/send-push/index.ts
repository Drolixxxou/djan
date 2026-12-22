// Tocsin — envoi des notifications push (Web Push / VAPID).
// Appelée par la base de données (pg_net, en-tête x-internal-secret) à chaque
// événement : nouvelle alerte, fin d'alerte, « j'arrive », demande d'adhésion…
// Une personne connectée peut aussi s'envoyer une notification de test.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Msg = { title: string; body: string; url: string; tag: string; kind: string };

let configPromise: Promise<{ secret: string }> | null = null;

function loadConfig() {
  if (!configPromise) {
    configPromise = (async () => {
      const get = async (key: string) => {
        const { data, error } = await db.rpc("get_app_config", { p_key: key });
        if (error) throw error;
        return data as string | null;
      };
      const [pub, priv, subject, secret] = await Promise.all([
        get("vapid_public"), get("vapid_private"), get("vapid_subject"), get("internal_secret"),
      ]);
      if (!pub || !priv || !secret) throw new Error("missing_config");
      webpush.setVapidDetails(subject ?? "mailto:tocsin@users.noreply.github.com", pub, priv);
      return { secret };
    })().catch((e) => {
      configPromise = null;
      throw e;
    });
  }
  return configPromise;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function nameOf(userId: string) {
  const { data } = await db.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  const name = (data?.display_name ?? "").trim();
  return name || "Un proche";
}

async function groupName(groupId: string) {
  const { data } = await db.from("groups").select("name").eq("id", groupId).maybeSingle();
  return data?.name ?? "ton groupe";
}

async function members(groupId: string, opts: { exclude?: string[]; adminsOnly?: boolean } = {}) {
  let q = db.from("memberships").select("user_id, role").eq("group_id", groupId);
  if (opts.adminsOnly) q = q.in("role", ["owner", "admin"]);
  const { data } = await q;
  const exclude = new Set(opts.exclude ?? []);
  return (data ?? []).map((m) => m.user_id as string).filter((id) => !exclude.has(id));
}

async function sendTo(userIds: string[], msg: Msg, urgency: "high" | "normal") {
  if (userIds.length === 0) return { sent: 0, failed: 0 };
  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  let sent = 0;
  let failed = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(msg),
        { TTL: msg.kind === "alert" ? 3600 : 86400, urgency },
      );
      sent++;
    } catch (e) {
      failed++;
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await db.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        console.error("push_error", code, (e as Error).message);
      }
    }
  }));
  return { sent, failed };
}

async function handle(payload: Record<string, string>) {
  switch (payload.type) {
    case "alert": {
      const { data: a } = await db.from("alerts")
        .select("id, sender_id, group_id, status").eq("id", payload.alert_id).maybeSingle();
      if (!a || !a.group_id || a.status !== "active") return { skipped: true };
      const [name, group, to] = await Promise.all([
        nameOf(a.sender_id), groupName(a.group_id), members(a.group_id, { exclude: [a.sender_id] }),
      ]);
      return sendTo(to, {
        title: `🚨 ALERTE · ${group}`,
        body: `${name} a besoin d'aide ! Ouvre l'alerte, préviens les secours et ne te mets pas en danger.`,
        url: `#/alert/${a.id}`,
        tag: `alert-${a.id}`,
        kind: "alert",
      }, "high");
    }
    case "closed": {
      const { data: a } = await db.from("alerts")
        .select("id, sender_id, group_id, status").eq("id", payload.alert_id).maybeSingle();
      if (!a || !a.group_id || a.status === "active") return { skipped: true };
      const [name, group, to] = await Promise.all([
        nameOf(a.sender_id), groupName(a.group_id), members(a.group_id, { exclude: [a.sender_id] }),
      ]);
      const body = a.status === "cancelled"
        ? `✅ Fausse alerte : ${name} a annulé l'alerte. Tout va bien.`
        : `✅ ${name} a terminé l'alerte.`;
      return sendTo(to, {
        title: `Djan · ${group}`, body, url: `#/alert/${a.id}`, tag: `alert-${a.id}`, kind: "closed",
      }, "high");
    }
    case "response": {
      const { data: a } = await db.from("alerts")
        .select("id, sender_id, group_id, status").eq("id", payload.alert_id).maybeSingle();
      if (!a || !a.group_id || a.status !== "active") return { skipped: true };
      const { data: r } = await db.from("alert_responses").select("status")
        .eq("alert_id", a.id).eq("user_id", payload.user_id).maybeSingle();
      if (r?.status !== "coming") return { skipped: true };
      const [responder, sender, group, to] = await Promise.all([
        nameOf(payload.user_id), nameOf(a.sender_id), groupName(a.group_id),
        members(a.group_id, { exclude: [payload.user_id] }),
      ]);
      return sendTo(to, {
        title: `Djan · ${group}`,
        body: `🏃 ${responder} part aider ${sender}.`,
        url: `#/alert/${a.id}`,
        tag: `resp-${a.id}-${payload.user_id}`,
        kind: "response",
      }, "high");
    }
    case "join_request": {
      const { data: r } = await db.from("join_requests")
        .select("id, group_id, user_id, status").eq("id", payload.request_id).maybeSingle();
      if (!r || r.status !== "pending") return { skipped: true };
      const [name, group, to] = await Promise.all([
        nameOf(r.user_id), groupName(r.group_id), members(r.group_id, { adminsOnly: true }),
      ]);
      return sendTo(to, {
        title: `Djan · ${group}`,
        body: `👋 ${name} demande à rejoindre ${group}. Ouvre Djan pour valider.`,
        url: `#/groups/${r.group_id}`,
        tag: `join-${r.id}`,
        kind: "join",
      }, "normal");
    }
    case "join_decided": {
      const { data: r } = await db.from("join_requests")
        .select("id, group_id, user_id, status").eq("id", payload.request_id).maybeSingle();
      if (!r || r.status === "pending") return { skipped: true };
      const group = await groupName(r.group_id);
      const approved = r.status === "approved";
      return sendTo([r.user_id], {
        title: "Djan",
        body: approved
          ? `🎉 Tu fais maintenant partie de « ${group} ».`
          : `Ta demande pour rejoindre « ${group} » a été refusée.`,
        url: approved ? `#/groups/${r.group_id}` : "#/groups",
        tag: `join-${r.id}`,
        kind: "join",
      }, "normal");
    }
    case "parent_consent": {
      // Un enfant a donné l'e-mail d'un parent : on envoie un lien au parent.
      const { data: c } = await db.rpc("consent_target", { p_id: payload.consent_id });
      if (!c?.email) return { skipped: true };
      // Lettres seulement : le prénom part dans un e-mail, il ne doit pas contenir de lien.
      const child = String(c.child_name ?? "").replace(/[^\p{L}\p{M}' -]/gu, "").trim() || "Un enfant";
      const { data: site } = await db.rpc("get_app_config", { p_key: "site_url" });
      const { error } = await db.auth.admin.inviteUserByEmail(c.email, {
        redirectTo: site ?? undefined,
        data: { child_name: child },
      });
      if (!error) return { invited: true };
      // Le parent a déjà un compte : la demande l'attend dans l'appli, on le prévient.
      if (!c.parent_id) {
        console.error("invite_error", error.message);
        return { invited: false };
      }
      return sendTo([c.parent_id], {
        title: "Djan",
        body: `${child} demande ton accord pour utiliser Djan.`,
        url: "#/enfants",
        tag: `consent-${payload.consent_id}`,
        kind: "consent",
      }, "high");
    }
    default:
      return { skipped: true };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let config: { secret: string };
  try {
    config = await loadConfig();
  } catch (e) {
    console.error("config_error", (e as Error).message);
    return json({ error: "server_not_configured" }, 500);
  }

  let payload: Record<string, string>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const internal = req.headers.get("x-internal-secret");
  if (internal && safeEqual(internal, config.secret)) {
    return json(await handle(payload));
  }

  // Seule action publique : se tester soi-même.
  if (payload.type === "test") {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await db.auth.getUser(jwt);
    if (!user) return json({ error: "unauthorized" }, 401);
    const result = await sendTo([user.id], {
      title: "Djan",
      body: "🔔 Les notifications fonctionnent sur cet appareil.",
      url: "#/settings",
      tag: "test",
      kind: "test",
    }, "high");
    return json(result);
  }

  return json({ error: "unauthorized" }, 401);
});
