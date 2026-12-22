// Numéros d'urgence selon le pays. Le pays est deviné avec le fuseau horaire
// de l'appareil (aucune donnée envoyée) et peut être corrigé dans les Réglages.
export interface EmergencyNumber { n: string; l: string }

export const COUNTRIES = {
  FR: { name: "France", nums: [{ n: "17", l: "Police" }, { n: "18", l: "Pompiers" }, { n: "15", l: "SAMU" }, { n: "112", l: "Urgence UE" }] },
  BE: { name: "Belgique", nums: [{ n: "112", l: "Secours" }, { n: "101", l: "Police" }] },
  CH: { name: "Suisse", nums: [{ n: "117", l: "Police" }, { n: "118", l: "Pompiers" }, { n: "144", l: "Ambulance" }, { n: "112", l: "Urgence" }] },
  LU: { name: "Luxembourg", nums: [{ n: "112", l: "Secours" }, { n: "113", l: "Police" }] },
  GB: { name: "Royaume-Uni", nums: [{ n: "999", l: "Urgence" }, { n: "112", l: "Urgence" }] },
  US: { name: "États-Unis / Canada", nums: [{ n: "911", l: "Urgence" }] },
  EU: { name: "Autre pays", nums: [{ n: "112", l: "Urgence" }] },
} satisfies Record<string, { name: string; nums: EmergencyNumber[] }>;

export type CountryCode = keyof typeof COUNTRIES;

const KEY = "tocsin-country";

const ZONES: Record<string, CountryCode> = {
  "Europe/Paris": "FR", "America/Martinique": "FR", "America/Guadeloupe": "FR", "America/Cayenne": "FR",
  "Indian/Reunion": "FR", "Indian/Mayotte": "FR",
  "Europe/Brussels": "BE", "Europe/Zurich": "CH", "Europe/Luxembourg": "LU", "Europe/London": "GB",
};
const NORTH_AMERICA = new Set(["New_York", "Detroit", "Chicago", "Denver", "Boise", "Phoenix", "Los_Angeles", "Anchorage",
  "Toronto", "Montreal", "Winnipeg", "Regina", "Edmonton", "Vancouver", "Halifax", "Moncton", "St_Johns"]
  .map((z) => `America/${z}`).concat("Pacific/Honolulu"));

export function detectCountry(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): CountryCode {
  return ZONES[zone] ?? (NORTH_AMERICA.has(zone) ? "US" : "EU");
}

/** Pays choisi à la main, ou null si détection automatique. */
export function chosenCountry(): CountryCode | null {
  const c = localStorage.getItem(KEY);
  return c && c in COUNTRIES ? (c as CountryCode) : null;
}

export function chooseCountry(c: CountryCode | null) {
  if (c) localStorage.setItem(KEY, c); else localStorage.removeItem(KEY);
}

export function emergency() {
  const code = chosenCountry() ?? detectCountry();
  return { code, ...COUNTRIES[code] } as { code: CountryCode; name: string; nums: EmergencyNumber[] };
}
