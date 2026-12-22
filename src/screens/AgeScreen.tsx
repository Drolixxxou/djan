import { useEffect, useState } from "react";
import { AgeForm, ParentForm } from "../components/AgeForms";
import { Icon } from "../components/Icon";
import { copyText, HoldButton, Sheet } from "../components/ui";
import { APP_NAME, SITE_URL } from "../config";
import { deleteAccount, signOut } from "../lib/account";
import * as api from "../lib/api";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";

/** L'âge, puis pour les moins de 15 ans l'accord d'un parent. « gate » : l'appli attend la réponse. */
export function AgeScreen({ gate = false }: { gate?: boolean }) {
  const { age, consents, email, profile, refreshAge, refreshProfile, toast } = useApp();
  const [again, setAgain] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const status = age?.status ?? "unknown";

  // En attente : on regarde régulièrement si le parent a répondu.
  useEffect(() => {
    if (status !== "pending") return;
    const t = window.setInterval(refreshAge, 15_000);
    return () => window.clearInterval(t);
  }, [status, refreshAge]);

  const run = async (action: () => Promise<void>) => {
    try { await action(); } catch (e) { toast(api.errorMessage(e), "error"); }
    await refreshAge();
  };

  const share = async () => {
    const text = `Je voudrais utiliser ${APP_NAME}, l'appli d'alerte en famille. J'ai besoin de ton accord : ouvre ce lien et connecte-toi avec ton adresse ${age?.parent_email ?? "e-mail"}. ${SITE_URL}#/enfants`;
    if (navigator.share) {
      try { await navigator.share({ title: APP_NAME, text }); return; } catch { /* annulé */ }
    }
    const ok = await copyText(text);
    toast(ok ? "Message copié, colle-le dans un SMS à ton parent." : "Impossible de copier.", ok ? "success" : "error");
  };

  let body;
  if (status === "unknown") {
    body = (
      <>
        {consents.length > 0 && <p>Un enfant demande ton accord. Dis-nous d'abord ton âge.</p>}
        <AgeForm onAge={(a) => run(() => api.declareAge(a))} />
      </>
    );
  } else if (status === "none" || again) {
    body = (
      <>
        <ParentForm initialName={profile?.display_name ?? ""} ownEmail={email} submitLabel="Demander l'accord"
          onSubmit={(v) => run(async () => {
            await api.requestParentConsent(v.parentEmail, v.name);
            setAgain(false);
            await refreshProfile();
          })} />
        {again && <button className="link" onClick={() => setAgain(false)}>Annuler</button>}
      </>
    );
  } else if (status === "pending") {
    body = (
      <>
        <span className="empty-icon"><Icon name="clock" size={28} /></span>
        <h2>On attend ton parent</h2>
        <p>Un e-mail avec un lien part vers <strong>{age?.parent_email}</strong>. Cette page s'ouvre dès que ton parent dit oui.</p>
        <p className="muted small">Ton parent ne trouve pas l'e-mail ? Qu'il ou elle regarde dans les spams, ou envoie-lui le lien toi-même.</p>
        <button className="btn primary big spring" onClick={share}><Icon name="share" size={18} /> Envoyer le lien moi-même</button>
        <div className="row gap">
          <button className="btn ghost spring grow" onClick={refreshAge}>Vérifier</button>
          <button className="btn ghost spring grow" onClick={() => setAgain(true)}>Autre e-mail</button>
        </div>
      </>
    );
  } else if (status === "refused") {
    body = (
      <>
        <h2>Ton parent a dit non</h2>
        <p>Parles-en avec lui ou elle. Si vous changez d'avis, tu peux refaire une demande.</p>
        <button className="btn primary big spring" onClick={() => setAgain(true)}>Refaire une demande</button>
      </>
    );
  } else {
    body = <p className="ok"><Icon name="check" size={16} /> C'est tout bon, merci.</p>;
  }

  return (
    <div className={gate ? "onboarding" : "screen"}>
      {!gate && (
        <div className="topbar">
          <button className="icon-btn spring" onClick={() => navigate("/")} aria-label="Retour"><Icon name="left" /></button>
          <h2>Ton âge</h2>
        </div>
      )}
      <section className="card">{body}</section>
      {gate && (
        <div className="auth-foot">
          <p>
            <a href="#/legal/confidentialite">Confidentialité</a> · <button className="link" onClick={signOut}>Se déconnecter</button>
            {" "}· <button className="link" onClick={() => setDeleteOpen(true)}>Supprimer mon compte</button>
          </p>
        </div>
      )}
      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Supprimer ton compte ?">
        <p>Ton compte et ta demande seront <strong>effacés tout de suite et définitivement</strong>.</p>
        <HoldButton className="danger-outline"
          onDone={() => { deleteAccount().catch((e) => toast(api.errorMessage(e), "error")); }}>
          Maintiens pour supprimer définitivement
        </HoldButton>
      </Sheet>
    </div>
  );
}
