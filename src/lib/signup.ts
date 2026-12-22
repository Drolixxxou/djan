// Réponses données avant la création du compte (âge, parent). Elles restent sur
// l'appareil et ne sont envoyées qu'une fois l'adresse e-mail vérifiée.
export interface Signup {
  age: number;
  name?: string;
  parentEmail?: string;
}

const KEY = "tocsin-signup";

export function saveSignup(s: Signup) {
  sessionStorage.setItem(KEY, JSON.stringify(s));
}

export function readSignup(): Signup | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Signup | null;
  } catch {
    return null;
  }
}

/** Lit puis efface les réponses : elles ne servent qu'une fois. */
export function takeSignup(): Signup | null {
  const s = readSignup();
  sessionStorage.removeItem(KEY);
  return s;
}
