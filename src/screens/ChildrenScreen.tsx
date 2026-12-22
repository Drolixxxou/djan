import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckRow } from "../components/AgeForms";
import { AgeWheel } from "../components/AgeWheel";
import { Icon } from "../components/Icon";
import { Avatar, Confirm, copyText, HoldButton, Sheet } from "../components/ui";
import { APP_NAME, SITE_URL } from "../config";
import * as api from "../lib/api";
import { displayName } from "../lib/format";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import type { Child, PendingConsent } from "../lib/types";

/** Ce que le parent doit savoir avant d'accepter. */
function ConsentFacts() {
  return (
    <ul className="facts">
      <li>{APP_NAME} sert à prévenir un groupe de proches en cas de besoin. Il ne remplace pas les secours.</li>
      <li>On enregistre son prénom, son âge, ses groupes, ses alertes et, s'il y en a une, son adresse e-mail.</li>
      <li>Sa position est envoyée <strong>seulement s'il ou elle lance une alerte</strong>, puis effacée au bout de 7 jours. Même toi, tu ne peux pas la voir le reste du temps.</li>
      <li>Tu peux retirer ton accord quand tu veux dans Réglages, « Mes enfants » : son compte est alors supprimé.</li>
    </ul>
  );
}

const PARENT_AGREES = `Je suis son parent ou responsable légal, et je suis d'accord pour que cet enfant utilise ${APP_NAME}.`;

function ConsentCard({ request }: { request: PendingConsent }) {
  const { refreshAge, toast } = useApp();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refuseOpen, setRefuseOpen] = useState(false);
  const name = displayName(request.child_name);

  const decide = async (approve: boolean) => {
    setBusy(true);
    try {
      await api.decideConsent(request.id, approve);
      toast(approve ? `C'est fait : ${name} peut utiliser ${APP_NAME}.` : "Demande refusée.", "success");
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
    setBusy(false);
    await refreshAge();
  };

  return (
    <section className="card">
      <h2>{name} demande ton accord</h2>
      <p>{name}, {request.child_age} ans, veut utiliser {APP_NAME} avec l'adresse {request.child_email}.</p>
      <ConsentFacts />
      <CheckRow checked={agree} onChange={setAgree}>{PARENT_AGREES}</CheckRow>
      <button className="btn primary big spring" disabled={!agree || busy} onClick={() => decide(true)}>Oui, je suis d'accord</button>
      <button className="btn ghost spring" disabled={busy} onClick={() => setRefuseOpen(true)}>Non, je refuse</button>
      <Confirm open={refuseOpen} title="Refuser ?" confirmLabel="Refuser" danger
        text={`${name} ne pourra pas utiliser ${APP_NAME}. Une nouvelle demande restera possible.`}
        onClose={() => setRefuseOpen(false)} onConfirm={() => decide(false)} />
    </section>
  );
}

/** Demandes en attente, affichées dès que le parent se connecte. */
export function ConsentGate({ onLater }: { onLater: () => void }) {
  const { consents } = useApp();
  return (
    <div className="onboarding">
      {consents.map((c) => <ConsentCard key={c.id} request={c} />)}
      <div className="auth-foot">
        <p><a href="#/legal/confidentialite">Lire la confidentialité</a> · <button className="link" onClick={onLater}>Décider plus tard</button></p>
      </div>
    </div>
  );
}

export function ChildrenScreen() {
  const { age, consents, toast } = useApp();
  const [children, setChildren] = useState<Child[]>([]);
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [removing, setRemoving] = useState<Child | null>(null);
  const adult = (age?.age ?? 0) >= 18;

  const load = useCallback(() => {
    if (adult) api.fetchMyChildren().then(setChildren).catch((e) => toast(api.errorMessage(e), "error"));
  }, [adult, toast]);
  useEffect(load, [load, consents]);

  const remove = async (c: Child) => {
    try {
      await api.deleteChild(c.child_id);
      toast("Accord retiré, compte supprimé.", "success");
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
    setRemoving(null);
    load();
  };

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn spring" onClick={() => navigate("/settings")} aria-label="Retour"><Icon name="left" /></button>
        <h2>Mes enfants</h2>
      </div>

      {!adult ? (
        <section className="card">
          {age?.age ? <p>Cette page est réservée aux parents.</p> : (
            <>
              <p>Dis-nous d'abord ton âge pour pouvoir ajouter un enfant.</p>
              <button className="btn primary spring" onClick={() => navigate("/age")}>Indiquer mon âge</button>
            </>
          )}
        </section>
      ) : (
        <>
          {consents.map((c) => <ConsentCard key={c.id} request={c} />)}

          {children.length > 0 && (
            <section className="card">
              {children.map((c) => (
                <div key={c.child_id} className="person wrap">
                  <Avatar name={displayName(c.name)} />
                  <div className="grow">
                    <strong>{displayName(c.name)}</strong>
                    <span className="muted small">{c.age} ans · accord donné le {new Date(c.since).toLocaleDateString("fr-FR")}</span>
                  </div>
                  {c.can_manage && (
                    <div className="row gap">
                      <button className="btn small ghost spring" onClick={async () => {
                        try { setCode({ name: c.name, code: await api.newChildCode(c.child_id) }); }
                        catch (e) { toast(api.errorMessage(e), "error"); }
                      }}>Nouveau code</button>
                      <button className="btn small danger-outline spring" onClick={() => setRemoving(c)}>Retirer</button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          <AddChild onCode={(name, c) => setCode({ name, code: c })} />
        </>
      )}

      <Sheet open={!!code} onClose={() => setCode(null)} title={`Code pour ${code?.name ?? ""}`}>
        {code && <ChildCode name={code.name} code={code.code} />}
      </Sheet>

      <Sheet open={!!removing} onClose={() => setRemoving(null)} title="Retirer ton accord ?">
        <p>Le compte de {displayName(removing?.name)} et toutes ses données seront <strong>effacés tout de suite et définitivement</strong>.</p>
        <button className="btn ghost spring" onClick={() => setRemoving(null)}>Garder le compte</button>
        <HoldButton className="danger-outline" onDone={() => { if (removing) remove(removing); }}>Maintiens pour retirer et supprimer</HoldButton>
      </Sheet>
    </div>
  );
}

function AddChild({ onCode }: { onCode: (name: string, code: string) => void }) {
  const { toast } = useApp();
  const [name, setName] = useState("");
  const [age, setAge] = useState<number | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast("Écris le prénom de ton enfant.", "error");
    if (age === null) return toast("Fais défiler le rouleau jusqu'à son âge.", "error");
    setBusy(true);
    try {
      onCode(n, await api.addChild(n, age));
      setName(""); setAge(null); setAgree(false);
    } catch (err) {
      toast(api.errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h3 className="card-title">Ajouter un enfant de moins de 15 ans</h3>
      <p className="muted small">Tu crées son compte ici, puis tu lui donnes un code. Il ne lui faut pas d'adresse e-mail.</p>
      <form onSubmit={submit}>
        <label className="label" htmlFor="new-child">Son prénom</label>
        <input id="new-child" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <span className="label spaced">Son âge</span>
        <AgeWheel label="Son âge" max={14} value={age} onChange={setAge} />
        <p className="hint">À partir de 15 ans, ton enfant s'inscrit directement.</p>
        <ConsentFacts />
        <CheckRow checked={agree} onChange={setAgree}>{PARENT_AGREES}</CheckRow>
        <button className="btn primary big spring" disabled={!agree || busy}>Créer son code</button>
      </form>
    </section>
  );
}

function ChildCode({ name, code }: { name: string; code: string }) {
  const { toast } = useApp();
  return (
    <div className="invite-card card">
      <div className="invite-code">{code.replace(/(.{4})/, "$1 ")}</div>
      <p className="muted small">Valable 48 heures, une seule fois.</p>
      <ol className="steps-list left">
        <li>Sur le téléphone de {name}, ouvre {APP_NAME}.</li>
        <li>Touche <strong>« J'ai un code de mon parent »</strong>.</li>
        <li>Tape ce code.</li>
      </ol>
      <button className="btn ghost spring" onClick={async () => {
        const ok = await copyText(`${SITE_URL} Touche « J'ai un code de mon parent » et tape : ${code}`);
        toast(ok ? "Message copié." : "Impossible de copier.", ok ? "success" : "error");
      }}><Icon name="copy" size={18} /> Copier le message</button>
    </div>
  );
}
