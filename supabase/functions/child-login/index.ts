// Djan — connexion d'un enfant avec le code donné par son parent.
// L'enfant n'a pas besoin d'adresse e-mail : un compte technique est créé, déjà
// autorisé par le parent. Le code (8 caractères, 48 h, usage unique) est vérifié
// en base. À déployer sans vérification JWT : l'enfant n'est pas encore connecté.
import { createClient } from "npm:@supabase/supabase-js@2";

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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function login(code: string) {
  const { data: claim, error } = await db.rpc("claim_child_code", { p_code: code });
  if (error) throw error;
  if (!claim) return null;

  let userId = claim.child_id as string | null;
  let email: string;
  const isNew = !userId;
  if (userId) {
    const { data, error } = await db.auth.admin.getUserById(userId);
    if (error || !data.user.email) throw error ?? new Error("no_email");
    email = data.user.email;
  } else {
    // « .invalid » n'existe pas sur internet : aucun message ne peut partir.
    email = `enfant-${crypto.randomUUID()}@djan.invalid`;
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
  }

  try {
    const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (linkError) throw linkError;
    const { error: finishError } = await db.rpc("finish_child_code", { p_code: code, p_user: userId });
    if (finishError) throw finishError;
    return { token_hash: link.properties.hashed_token };
  } catch (e) {
    if (isNew) await db.auth.admin.deleteUser(userId!);
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const result = code.length === 8 ? await login(code) : null;
    // Réponse 200 dans tous les cas prévus : l'appli lit le champ « error ».
    return json(result ?? { error: "invalid_child_code" });
  } catch (e) {
    console.error("child_login_error", (e as Error).message);
    return json({ error: "server_error" }, 500);
  }
});
