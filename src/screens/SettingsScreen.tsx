import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { TriggerButton } from "../components/TriggerButton";
import { TriggerModePicker } from "../components/TriggerModePicker";
import { Avatar, Confirm, hashTone } from "../components/ui";
import { APP_VERSION, DOWNLOAD_URL } from "../config";
import * as api from "../lib/api";
import { desktop, isDesktop } from "../lib/desktop";
import { displayName } from "../lib/format";
import { getPosition, locationPermission } from "../lib/geo";
import { disablePushOnThisDevice, enablePush, getPushState, isAndroid, isIOS, isStandalone, type PushState } from "../lib/push";
import { beep } from "../lib/siren";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/store";
import type { TriggerMode } from "../lib/types";

const PUSH_TEXT: Record<PushState, string> = {
  on: "Activées sur cet appareil",
  off: "Désactivées",
  denied: "Bloquées dans les réglages du téléphone",
  unsupported: "Non gérées par ce navigateur",
  "needs-install": "Installe d'abord l'appli sur l'écran d'accueil",
};

export function SettingsScreen() {
  const { profile, userId, email, setProfile, toast } = useApp();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [push, setPush] = useState<PushState | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  const [autoLaunch, setAutoLaunch] = useState<boolean | null>(null);
  const [tested, setTested] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  useEffect(() => {
    getPushState().then(setPush);
    locationPermission().then(setGeo);
    desktop?.getAutoLaunch().then(setAutoLaunch);
  }, []);

  const mode = profile?.trigger_mode ?? "long_press";

  const saveMode = async (m: TriggerMode) => {
    if (!profile) return;
    setProfile({ ...profile, trigger_mode: m });
    setTested(false);
    try {
      await api.updateProfile(userId, { trigger_mode: m });
      toast("Geste enregistré.", "success");
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  const saveName = async () => {
    const n = name.trim();
    if (!profile || !n || n === profile.display_name) return;
    try {
      await api.updateProfile(userId, { display_name: n });
      setProfile({ ...profile, display_name: n });
      toast("Prénom enregistré.", "success");
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  return (
    <div className="screen">
      <Header title="Réglages" />

      <section className="card">
        <h3 className="card-title">Geste de déclenchement</h3>
        <p className="muted small">Choisis comment tu lances une alerte depuis l'accueil.</p>
        <TriggerModePicker value={mode} onChange={saveMode} />
        <div className="test-zone">
          <span className="muted small">Zone d'essai — n'envoie aucune alerte</span>
          <TriggerButton compact mode={mode} label={tested ? "OK !" : "ESSAI"} sublabel="Test"
            onTrigger={() => { setTested(true); beep(1200, 150); window.setTimeout(() => setTested(false), 1500); }} />
          {tested && <span className="ok"><Icon name="check" size={16} /> Geste reconnu</span>}
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Mon profil</h3>
        <div className="row gap">
          <Avatar name={displayName(name)} size={46} tone={hashTone(userId)} />
          <div className="grow">
            <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)}
              onBlur={saveName} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
            <span className="muted small">{email}</span>
          </div>
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Cet appareil</h3>

        <div className="perm">
          <span className="perm-icon"><Icon name="bell" /></span>
          <div className="grow">
            <strong>Notifications</strong>
            <p className="muted small">{isDesktop() ? "L'app PC sonne tant qu'elle est ouverte (même réduite)." : push ? PUSH_TEXT[push] : "…"}</p>
          </div>
          {!isDesktop() && push !== "on" && push !== "unsupported" && push !== "needs-install" && (
            <button className="btn small primary spring" onClick={async () => {
              try { setPush(await enablePush()); } catch (e) { toast(api.errorMessage(e), "error"); }
            }}>Activer</button>
          )}
          {push === "on" && !isDesktop() && (
            <button className="btn small ghost spring" onClick={async () => {
              try {
                const r = await api.sendTestPush();
                toast(r.sent > 0 ? "Notification de test envoyée !" : "Aucun appareil abonné. Réactive les notifications.", r.sent > 0 ? "success" : "error");
              } catch (e) { toast(api.errorMessage(e), "error"); }
            }}>Tester</button>
          )}
        </div>

        {!isDesktop() && (
          <div className="perm">
            <span className="perm-icon"><Icon name="pin" /></span>
            <div className="grow">
              <strong>Localisation</strong>
              <p className="muted small">
                {geo === "granted" ? "Autorisée" : geo === "denied" ? "Bloquée dans les réglages" : geo === "unsupported" ? "Non disponible" : "Pas encore autorisée"}
              </p>
            </div>
            {geo !== "granted" && geo !== "unsupported" && (
              <button className="btn small primary spring" onClick={async () => {
                try { await getPosition({ timeout: 15000 }); setGeo("granted"); } catch { setGeo("denied"); }
              }}>Autoriser</button>
            )}
          </div>
        )}

        {isDesktop() && autoLaunch !== null && (
          <label className="perm toggle-row">
            <span className="perm-icon"><Icon name="monitor" /></span>
            <div className="grow">
              <strong>Lancer au démarrage</strong>
              <p className="muted small">Tocsin s'ouvre avec Windows pour ne rater aucune alerte.</p>
            </div>
            <input type="checkbox" className="switch" checked={autoLaunch}
              onChange={async (e) => setAutoLaunch(await desktop!.setAutoLaunch(e.target.checked))} />
          </label>
        )}

        <p className="hint">
          Important : sur téléphone, une application web ne peut pas sonner en mode silencieux ni en « Ne pas déranger ».
          Ajoute Tocsin aux exceptions de « Ne pas déranger » si ton téléphone le permet.
        </p>
      </section>

      {!isDesktop() && (
        <section className="card">
          <h3 className="card-title">Installer Tocsin</h3>
          {isIOS() && !isStandalone() && (
            <ol className="steps-list">
              <li>Ouvre ce site dans <strong>Safari</strong>.</li>
              <li>Touche le bouton <strong>Partager</strong> (carré avec une flèche).</li>
              <li>Choisis <strong>« Sur l'écran d'accueil »</strong>, puis ouvre Tocsin depuis l'icône.</li>
            </ol>
          )}
          {isAndroid() && !isStandalone() && (
            <ol className="steps-list">
              <li>Ouvre le menu <strong>⋮</strong> de Chrome.</li>
              <li>Choisis <strong>« Installer l'application »</strong> ou « Ajouter à l'écran d'accueil ».</li>
            </ol>
          )}
          {isStandalone() && <p className="ok"><Icon name="check" size={16} /> Tocsin est installé sur cet appareil.</p>}
          {!isIOS() && !isAndroid() && (
            <p className="muted small">Sur PC, télécharge l'application Windows pour recevoir les alertes avec une vraie sonnerie.</p>
          )}
          {DOWNLOAD_URL && (
            <a className="btn ghost spring" href={DOWNLOAD_URL} target="_blank" rel="noreferrer">
              <Icon name="download" size={18} /> Application PC (Windows)
            </a>
          )}
        </section>
      )}

      <section className="card">
        <h3 className="card-title">Vie privée</h3>
        <p className="muted small">
          Ta position n'est envoyée <strong>que pendant une alerte</strong>, uniquement aux membres du groupe alerté,
          et elle est effacée au bout de 7 jours. Tocsin est open source : tout le monde peut vérifier le code.
        </p>
      </section>

      <button className="btn ghost spring" onClick={() => setLogoutOpen(true)}>
        <Icon name="logout" size={18} /> Se déconnecter
      </button>
      <p className="muted small center-text" style={{ marginTop: 14 }}>Tocsin v{APP_VERSION} · open source</p>

      <Confirm open={logoutOpen} title="Se déconnecter ?" confirmLabel="Se déconnecter" danger
        text="Tu ne recevras plus les alertes sur cet appareil tant que tu ne te reconnectes pas."
        onClose={() => setLogoutOpen(false)}
        onConfirm={async () => {
          await disablePushOnThisDevice();
          await supabase.auth.signOut();
        }} />
    </div>
  );
}
