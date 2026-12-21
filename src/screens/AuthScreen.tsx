import { useState, type FormEvent } from "react";
import { AlertSymbol } from "../components/AlertSymbol";
import { Icon } from "../components/Icon";
import { SUPABASE_KEY, SUPABASE_URL } from "../config";
import { errorMessage } from "../lib/api";
import { supabase } from "../lib/supabase";

type Mode = "login" | "signup";

const SIGNUP_ERRORS: Record<string, string> = {
  invalid_email: "Adresse e-mail invalide.",
  weak_password: "Le mot de passe doit faire au moins 8 caractères.",
  email_taken: "Un compte existe déjà avec cet e-mail. Connecte-toi.",
  rate_limited: "Trop de comptes créés d'ici. Réessaie dans une heure.",
};

async function createAccount(email: string, password: string): Promise<string | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) return null;
    const body = await res.json().catch(() => ({}));
    return SIGNUP_ERRORS[body?.error] ?? "Impossible de créer le compte. Réessaie.";
  } catch {
    return "Pas de connexion internet. Réessaie.";
  }
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return setError("Adresse e-mail invalide.");
    if (password.length < 8) return setError("Le mot de passe doit faire au moins 8 caractères.");
    setBusy(true);
    if (mode === "signup") {
      const err = await createAccount(clean, password);
      if (err) {
        setBusy(false);
        if (err === SIGNUP_ERRORS.email_taken) setMode("login");
        return setError(err);
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email: clean, password });
    setBusy(false);
    if (error) {
      if (error.status === 429) return setError("Trop d'essais. Attends quelques minutes.");
      if (error.status === 400) return setError("E-mail ou mot de passe incorrect.");
      return setError(errorMessage(error));
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
  };

  return (
    <div className="auth">
      <div className="auth-hero">
        <div className="auth-bell"><AlertSymbol size={120} /></div>
        <h1>Tocsin</h1>
        <p>Un appui, tes proches accourent.</p>
      </div>

      <div className="card auth-card">
        <div className="seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "on" : ""}
            onClick={() => switchMode("signup")}>Créer un compte</button>
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""}
            onClick={() => switchMode("login")}>Me connecter</button>
        </div>

        <form onSubmit={submit}>
          <label className="label" htmlFor="email">Ton adresse e-mail</label>
          <div className="input-icon">
            <Icon name="mail" size={20} />
            <input id="email" type="email" inputMode="email" autoComplete="email" placeholder="prenom@exemple.fr"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>

          <label className="label" htmlFor="password" style={{ marginTop: 14 }}>
            {mode === "signup" ? "Choisis un mot de passe" : "Ton mot de passe"}
          </label>
          <div className="input-icon">
            <Icon name="lock" size={20} />
            <input id="password" type={show ? "text" : "password"} placeholder="8 caractères minimum"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="input-action" onClick={() => setShow((s) => !s)}
              aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
              <Icon name="eye" size={20} />
            </button>
          </div>
          {mode === "signup" && (
            <p className="hint">Un compte par personne, enfants compris. Retiens bien ton mot de passe.</p>
          )}

          {error && <p className="error">{error}</p>}
          <button className="btn primary big spring" disabled={busy}>
            {busy ? "Un instant…" : mode === "signup" ? "Créer mon compte" : "Me connecter"}
          </button>
        </form>
      </div>

      <p className="auth-foot">
        Application familiale open source. En cas de danger immédiat, appelle le <a href="tel:17">17</a> ou le{" "}
        <a href="tel:112">112</a>.
      </p>
    </div>
  );
}
