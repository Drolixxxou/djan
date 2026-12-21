import { useEffect, useState, type FormEvent } from "react";
import { AlertSymbol } from "../components/AlertSymbol";
import { Icon } from "../components/Icon";
import { errorMessage } from "../lib/api";
import { supabase } from "../lib/supabase";

// Connexion sans mot de passe : un code aléatoire à usage unique est envoyé
// par e-mail (généré et vérifié par Supabase, valable 1 h, remplacé à chaque
// nouvelle demande). Le compte est créé au premier code validé.
const RESEND_SECONDS = 60;

function sendError(error: { status?: number; message?: string; code?: string }) {
  const msg = (error.message ?? "").toLowerCase();
  if (error.status === 429 || msg.includes("rate limit")) {
    return "Trop de demandes. Attends une minute avant de redemander un code.";
  }
  if (msg.includes("not authorized") || msg.includes("not allowed")) {
    return "L'envoi d'e-mails n'est pas encore activé pour cette adresse. Réessaie un peu plus tard.";
  }
  return errorMessage(error);
}

export function AuthScreen() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    setInfo(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return setError("Adresse e-mail invalide.");
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setError(sendError(error));
    setEmail(clean);
    setCode("");
    setStep("code");
    setWait(RESEND_SECONDS);
    setInfo("Code envoyé ! Regarde ta boîte mail (et les spams).");
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setError("Le code contient au moins 6 chiffres.");
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    setBusy(false);
    if (error) setError("Code incorrect ou expiré. Vérifie le dernier e-mail reçu, ou demande un nouveau code.");
  };

  return (
    <div className="auth">
      <div className="auth-hero">
        <div className="auth-bell"><AlertSymbol size={120} /></div>
        <h1>Tocsin</h1>
        <p>Un appui, tes proches accourent.</p>
      </div>

      <div className="card auth-card">
        {step === "email" ? (
          <form onSubmit={sendCode}>
            <label className="label" htmlFor="email">Ton adresse e-mail</label>
            <div className="input-icon">
              <Icon name="mail" size={20} />
              <input id="email" type="email" inputMode="email" autoComplete="email" placeholder="prenom@exemple.fr"
                value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
            <p className="hint">On t'envoie un code par e-mail. Pas de mot de passe à retenir. Un compte par personne, enfants compris.</p>
            {error && <p className="error">{error}</p>}
            <button className="btn primary big spring" disabled={busy}>{busy ? "Envoi…" : "Recevoir mon code"}</button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <label className="label" htmlFor="code">Code reçu par e-mail</label>
            <input id="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={10}
              placeholder="••••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
            <p className="hint">Envoyé à <strong>{email}</strong></p>
            {info && <p className="ok">{info}</p>}
            {error && <p className="error">{error}</p>}
            <button className="btn primary big spring" disabled={busy}>{busy ? "Vérification…" : "Me connecter"}</button>
            <div className="row between" style={{ marginTop: 14 }}>
              <button type="button" className="link" onClick={() => { setStep("email"); setCode(""); setError(null); setInfo(null); }}>
                Changer d'adresse
              </button>
              <button type="button" className="link" disabled={busy || wait > 0} onClick={() => sendCode()}>
                {wait > 0 ? `Renvoyer (${wait} s)` : "Renvoyer le code"}
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="auth-foot">
        Application familiale open source. En cas de danger immédiat, appelle le <a href="tel:17">17</a> ou le{" "}
        <a href="tel:112">112</a>.
      </p>
    </div>
  );
}
