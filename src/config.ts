// Valeurs publiques (pas des secrets) : l'URL du projet Supabase, la clé
// « publishable » et la clé publique VAPID. Pour ta propre instance, copie
// .env.example vers .env.local et remplace-les.
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? "https://fjwmbagppbttmjgzcuuh.supabase.co";

export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_u9gHlseZFroFdjb15LB3MA_s5fzm_-B";

export const VAPID_PUBLIC_KEY: string =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ??
  "BF9J41VBbFdt4C1cuTZabPaJXOLgGGwMFxhm7fKsCW1d7RXJjP5vgE7JqzNYdYwKUgJEyKM_yiDfLK6jRDLCdiw";

// Page des téléchargements (application PC). À mettre à jour quand le dépôt GitHub existe.
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL ?? "";

export const APP_VERSION = "0.1.0";

// Durée du compte à rebours d'annulation (secondes)
export const CANCEL_SECONDS = 10;

// Une alerte plus vieille que ça n'est plus considérée comme « en cours »
export const ALERT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
