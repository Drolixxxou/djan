import { useState, type FormEvent } from "react";
import { APP_NAME } from "../config";
import { AgeWheel } from "./AgeWheel";
import { Icon } from "./Icon";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Demande l'âge, puis le fait confirmer : il ne peut pas être changé ensuite. */
export function AgeForm({ onAge }: { onAge: (age: number) => void | Promise<void> }) {
  const [age, setAge] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (age === null) return setError("Fais défiler le rouleau jusqu'à ton âge.");
    setError(null);
    setAsked(true);
  };

  if (asked && age !== null) {
    return (
      <div>
        <h3 className="center-text">Tu as {age} {age > 1 ? "ans" : "an"}, c'est bien ça ?</h3>
        <p className="hint center-text">Tu ne pourras pas changer ton âge ensuite.</p>
        <div className="row gap">
          <button type="button" className="btn ghost spring grow" onClick={() => setAsked(false)}>Corriger</button>
          <button type="button" className="btn primary spring grow" disabled={busy}
            onClick={async () => { setBusy(true); try { await onAge(age); } finally { setBusy(false); } }}>Oui</button>
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={submit}>
      <span className="label">Quel âge as-tu ?</span>
      <AgeWheel label="Ton âge" value={age} onChange={(a) => { setAge(a); setError(null); }} />
      <p className="hint">
        On a besoin de ton vrai âge : selon l'âge, la loi demande l'accord d'un parent. Les membres de tes groupes ne le
        verront pas.
      </p>
      {error && <p className="error">{error}</p>}
      <button className="btn primary big spring">Continuer</button>
    </form>
  );
}

/** Moins de 15 ans : la case à cocher et l'e-mail d'un parent. */
export function ParentForm({ initialName, ownEmail, submitLabel, onSubmit }: {
  initialName: string; ownEmail?: string; submitLabel: string;
  onSubmit: (v: { name: string; parentEmail: string }) => void | Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [parentEmail, setParentEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = parentEmail.trim().toLowerCase();
    if (!name.trim()) return setError("Écris ton prénom, pour que ton parent sache que c'est toi.");
    if (!EMAIL_RE.test(clean)) return setError("L'adresse e-mail de ton parent n'est pas valide.");
    if (clean === ownEmail?.toLowerCase()) return setError("Mets l'adresse de ton parent, pas la tienne.");
    if (!agree) return setError("Coche la case si tes parents sont d'accord. Sinon, parles-en d'abord avec eux.");
    setError(null);
    setBusy(true);
    try { await onSubmit({ name: name.trim(), parentEmail: clean }); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit}>
      <h3>Il faut l'accord d'un parent</h3>
      <p className="hint">
        Tu as moins de 15 ans. Un de tes parents va recevoir un e-mail avec un lien. Dès qu'il ou elle dit oui, tu peux
        utiliser {APP_NAME}.
      </p>
      <label className="label" htmlFor="child-name">Ton prénom</label>
      <input id="child-name" className="input" maxLength={40} autoComplete="given-name" value={name}
        onChange={(e) => setName(e.target.value)} />
      <label className="label spaced" htmlFor="parent-email">L'e-mail d'un de tes parents</label>
      <div className="input-icon">
        <Icon name="mail" size={20} />
        <input id="parent-email" type="email" inputMode="email" autoComplete="off" placeholder="parent@exemple.fr"
          value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} />
      </div>
      <CheckRow checked={agree} onChange={setAgree}>Mes parents sont d'accord pour que j'utilise {APP_NAME}.</CheckRow>
      {error && <p className="error">{error}</p>}
      <button className="btn primary big spring" disabled={busy}>{busy ? "Envoi…" : submitLabel}</button>
    </form>
  );
}

export function CheckRow({ checked, onChange, children }: {
  checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode;
}) {
  return (
    <label className="check-row">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
