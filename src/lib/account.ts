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

/** Supprime le compte, puis nettoie l'appareil et revient à la connexion. */
export async function deleteAccount() {
  await deleteMyAccount();
  await disablePushOnThisDevice();
  forgetPosition();
  navigate("/");
  await supabase.auth.signOut({ scope: "local" });
}
