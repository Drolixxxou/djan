import { deleteMyAccount } from "./api";
import { forgetPosition } from "./geo";
import { disablePushOnThisDevice } from "./push";
import { navigate } from "./router";
import { supabase } from "./supabase";

// Compte créé par un parent : l'adresse est technique, elle ne reçoit rien.
export const isParentMadeAccount = (email: string) => email.endsWith("@djan.invalid");

export async function signOut() {
  await disablePushOnThisDevice();
  forgetPosition();
  await supabase.auth.signOut();
}

/**
 * Le compte n'existe plus sur le serveur (effacé ailleurs, ou par un parent) :
 * on ramène l'appareil à l'inscription. Seule une réponse claire du serveur
 * compte : hors ligne ou en cas de panne, on ne déconnecte jamais.
 */
export async function leaveIfAccountGone() {
  const { error } = await supabase.auth.getUser();
  if (error?.code !== "user_not_found" && error?.code !== "session_not_found") return;
  await disablePushOnThisDevice();
  forgetPosition();
  navigate("/");
  await supabase.auth.signOut({ scope: "local" });
}

/** Supprime le compte, puis nettoie l'appareil et revient à la connexion. */
export async function deleteAccount() {
  await deleteMyAccount();
  await disablePushOnThisDevice();
  forgetPosition();
  navigate("/");
  await supabase.auth.signOut({ scope: "local" });
}
