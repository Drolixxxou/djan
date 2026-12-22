import { useEffect, useState, type FormEvent } from "react";
import { APP_NAME } from "../config";
import { AgeForm, EMAIL_RE, ParentForm } from "../components/AgeForms";
import { Logo } from "../components/AlertSymbol";
import { Icon } from "../components/Icon";
import { EmergencyReminder } from "../components/ui";
import { errorMessage, loginWithChildCode } from "../lib/api";
import { readSignup, saveSignup } from "../lib/signup";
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

// Lien reçu par e-mail périmé ou déjà utilisé (lu avant que l'adresse soit nettoyée).
const LINK_FAILED = /[#&]error(_code)?=/.test(window.location.hash);

type Step = "age" | "parent" | "email" | "code" | "child";

function firstStep(): Step {
  const s = readSignup();
  return !s ? "age" : s.age < 15 && !s.parentEmail ? "parent" : "email";
}

/** « forParent » : ouvert depuis le lien envoyé à un parent. */
export function AuthScreen({ forParent = false }: { forParent?: boolean }) {
  const [step, setStep] = useState<Step>(firstStep);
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
    if (!EMAIL_RE.test(clean)) return setError("Adresse e-mail invalide.");
    if (clean === readSignup()?.parentEmail) return setError("Ici, mets ton adresse à toi, pas celle de ton parent.");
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

  const verifyChild = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length !== 8) return setError("Le code contient 8 caractères.");
    setBusy(true);
    try { await loginWithChildCode(code); } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  };

  const goTo = (s: Step) => { setStep(s); setCode(""); setError(null); setInfo(null); };

  return (
    <div className="auth">
      <div className="auth-hero">
        <Logo size={128} />
        <h1>{APP_NAME}</h1>
        <p>Un appui, tes proches accourent.</p>
      </div>

      <div className="card auth-card">
        {LINK_FAILED && step !== "code" && (
          <p className="warn">Ce lien a expiré ou a déjà servi. Connecte-toi avec ton adresse e-mail : la demande t'attend.</p>
        )}
        {forParent && step !== "code" && (
          <p>Un enfant demande ton accord ? Connecte-toi avec <strong>l'adresse e-mail donnée par l'enfant</strong>.</p>
        )}
        {step === "age" ? (
          <>
            <AgeForm onAge={(age) => { saveSignup({ age }); goTo(age < 15 ? "parent" : "email"); }} />
            <div className="auth-links">
              <button type="button" className="link" onClick={() => goTo("email")}>J'ai déjà un compte</button>
              <button type="button" className="link" onClick={() => goTo("child")}>J'ai un code de mon parent</button>
            </div>
          </>
        ) : step === "parent" ? (
          <>
            <ParentForm initialName={readSignup()?.name ?? ""} submitLabel="Continuer"
              onSubmit={(v) => { saveSignup({ age: readSignup()?.age ?? 0, ...v }); goTo("email"); }} />
            <div className="auth-links">
              <button type="button" className="link" onClick={() => goTo("child")}>J'ai un code de mon parent</button>
            </div>
          </>
        ) : step === "child" ? (
          <form onSubmit={verifyChild}>
            <label className="label" htmlFor="child-code">Le code donné par ton parent</label>
            <input id="child-code" className="input code" autoComplete="off" autoCapitalize="characters" maxLength={9}
              value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} autoFocus />
            <p className="hint">Ton parent le trouve dans {APP_NAME} : Réglages, puis « Mes enfants ».</p>
            {error && <p className="error">{error}</p>}
            <button className="btn primary big spring" disabled={busy}>{busy ? "Vérification…" : "Me connecter"}</button>
            <div className="auth-links">
              <button type="button" className="link" onClick={() => goTo(firstStep())}>Retour</button>
            </div>
          </form>
        ) : step === "email" ? (
          <form onSubmit={sendCode}>
            <label className="label" htmlFor="email">Ton adresse e-mail</label>
            <div className="input-icon">
              <Icon name="mail" size={20} />
              <input id="email" type="email" inputMode="email" autoComplete="email" placeholder="prenom@exemple.fr"
                value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
            <p className="hint">On t'envoie un code par e-mail. Pas de mot de passe à retenir. Un compte par personne.</p>
            {error && <p className="error">{error}</p>}
            <button className="btn primary big spring" disabled={busy}>{busy ? "Envoi…" : "Recevoir mon code"}</button>
            {!readSignup() && (
              <div className="auth-links">
                <button type="button" className="link" onClick={() => goTo("age")}>Créer un compte</button>
              </div>
            )}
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
              <button type="button" className="link" onClick={() => goTo("email")}>
                Changer d'adresse
              </button>
              <button type="button" className="link" disabled={busy || wait > 0} onClick={() => sendCode()}>
                {wait > 0 ? `Renvoyer (${wait} s)` : "Renvoyer le code"}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="auth-foot">
        <p>
          En continuant, tu acceptes les <a href="#/legal/conditions">conditions</a>. Voir aussi la{" "}
          <a href="#/legal/confidentialite">confidentialité</a> et les <a href="#/legal/mentions">mentions légales</a>.
        </p>
        <EmergencyReminder />
      </div>
    </div>
  );
}
