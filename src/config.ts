// Nom affiché dans toute l'application.
export const APP_NAME = "Djan";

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

// Adresse publique du site, pour les liens envoyés aux parents et aux enfants.
export const SITE_URL: string = import.meta.env.VITE_SITE_URL || "https://drolixxxou.github.io/tocsin/";

// Version du texte accepté par le parent : à changer si ce texte change.
export const CONSENT_VERSION = "2026-12-22";

// Page des téléchargements (application PC). À mettre à jour quand le dépôt GitHub existe.
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL ?? "";

// Informations légales affichées dans l'appli (page « Informations légales »).
// Obligatoire : le RGPD (art. 13) demande l'identité et un
// moyen de contacter le responsable. Tant que c'est vide, la page le signale.
export const LEGAL = {
  publisher: (import.meta.env.VITE_LEGAL_PUBLISHER ?? "Naïl Bekdas") as string,
  contactEmail: (import.meta.env.VITE_LEGAL_EMAIL ?? "djan.contact@gmail.com") as string,
  github: "Drolixxxou",
  updated: "22 décembre 2026",
};

// Le numéro vient de package.json.
export const APP_VERSION = __APP_VERSION__;

// Durée du compte à rebours d'annulation (secondes)
export const CANCEL_SECONDS = 10;

// Une alerte plus vieille que ça n'est plus considérée comme « en cours »
export const ALERT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
