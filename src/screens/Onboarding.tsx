import { useState } from "react";
import { APP_NAME } from "../config";
import { Logo } from "../components/AlertSymbol";
import { Icon } from "../components/Icon";
import { TriggerModePicker } from "../components/TriggerModePicker";
import { errorMessage, updateProfile } from "../lib/api";
import { getPosition } from "../lib/geo";
import { enablePush, isIOS, isStandalone, type PushState } from "../lib/push";
import { isDesktop } from "../lib/desktop";
import { useApp } from "../lib/store";
import type { TriggerMode } from "../lib/types";

export function Onboarding() {
  const { userId, profile, setProfile, toast } = useApp();
  const [step, setStep] = useState(profile?.display_name ? (profile.trigger_mode ? 2 : 1) : 0);
  const [name, setName] = useState(profile?.display_name ?? "");
  const [mode, setMode] = useState<TriggerMode | null>(profile?.trigger_mode ?? null);
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState<PushState | null>(null);
  const [geo, setGeo] = useState<"ok" | "denied" | null>(null);

  const saveName = async () => {
    const n = name.trim();
    if (n.length < 1) return toast("Écris ton prénom.", "error");
    setBusy(true);
    try {
      await updateProfile(userId, { display_name: n });
      setStep(1);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveMode = async () => {
    if (!mode) return toast("Choisis un geste pour déclencher l'alerte.", "error");
    setBusy(true);
    try {
      await updateProfile(userId, { trigger_mode: mode });
      setStep(2);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    setProfile({ id: userId, display_name: name.trim(), trigger_mode: mode, world_enabled: profile?.world_enabled ?? false });
  };

  return (
    <div className="onboarding">
      <div className="steps">
        {[0, 1, 2].map((i) => <span key={i} className={`step-dot ${i <= step ? "on" : ""}`} />)}
      </div>

      {step === 0 && (
        <section className="card">
          <div className="ob-icon"><Logo size={104} /></div>
          <h2>Bienvenue sur {APP_NAME}</h2>
          <p className="muted">Comment tes proches t'appellent-ils ? Ce prénom apparaîtra dans les alertes.</p>
          <input className="input" placeholder="Ton prénom" maxLength={40} value={name}
            onChange={(e) => setName(e.target.value)} autoFocus onKeyDown={(e) => e.key === "Enter" && saveName()} />
          <button className="btn primary big spring" disabled={busy} onClick={saveName}>Continuer</button>
        </section>
      )}

      {step === 1 && (
        <section className="card">
          <h2>Ton geste d'alerte</h2>
          <p className="muted">
            Choisis comment tu déclenches l'alerte. Tu pourras le changer plus tard dans les Réglages.
          </p>
          <TriggerModePicker value={mode} onChange={setMode} />
          <button className="btn primary big spring" disabled={busy || !mode} onClick={saveMode}>Valider ce geste</button>
        </section>
      )}

      {step === 2 && (
        <section className="card">
          <h2>Dernière étape</h2>
          <p className="muted">Pour que {APP_NAME} marche vraiment, autorise ces deux choses.</p>

          <div className="perm">
            <span className="perm-icon"><Icon name="bell" /></span>
            <div className="grow">
              <strong>Notifications</strong>
              <p className="muted small">Pour recevoir les alertes de tes proches.</p>
              {push === "needs-install" && (
                <p className="warn small">
                  Sur iPhone : ajoute d'abord {APP_NAME} à l'écran d'accueil (bouton Partager puis « Sur l'écran d'accueil »),
                  puis ouvre-le depuis l'icône.
                </p>
              )}
              {push === "denied" && <p className="warn small">Refusé. Active-les dans les réglages du téléphone.</p>}
              {push === "unsupported" && <p className="warn small">Ce navigateur ne gère pas les notifications.</p>}
            </div>
            {push === "on" ? <span className="ok-chip"><Icon name="check" size={16} /> OK</span> : (
              <button className="btn small primary spring" onClick={async () => {
                try { setPush(await enablePush()); } catch (e) { toast(errorMessage(e), "error"); }
              }}>Activer</button>
            )}
          </div>

          {!isDesktop() && (
            <div className="perm">
              <span className="perm-icon"><Icon name="pin" /></span>
              <div className="grow">
                <strong>Localisation</strong>
                <p className="muted small">Pour envoyer ta position quand tu déclenches une alerte. Jamais partagée sinon.</p>
                {geo === "denied" && <p className="warn small">Refusée. Active-la dans les réglages du navigateur.</p>}
              </div>
              {geo === "ok" ? <span className="ok-chip"><Icon name="check" size={16} /> OK</span> : (
                <button className="btn small primary spring" onClick={async () => {
                  try { await getPosition({ timeout: 15000 }); setGeo("ok"); } catch { setGeo("denied"); }
                }}>Autoriser</button>
              )}
            </div>
          )}

          {isIOS() && !isStandalone() && (
            <p className="hint">Astuce iPhone : installe {APP_NAME} sur l'écran d'accueil pour recevoir les alertes.</p>
          )}

          <button className="btn primary big spring" onClick={finish}>C'est parti</button>
        </section>
      )}
    </div>
  );
}
