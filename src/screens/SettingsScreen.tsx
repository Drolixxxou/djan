import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { TriggerButton } from "../components/TriggerButton";
import { TriggerModePicker } from "../components/TriggerModePicker";
import { Avatar, Confirm, EmergencyNumbers, HoldButton, Sheet } from "../components/ui";
import { APP_NAME, APP_VERSION, DOWNLOAD_URL } from "../config";
import { deleteAccount as removeAccount, isParentMadeAccount, signOut } from "../lib/account";
import * as api from "../lib/api";
import { desktop, isDesktop } from "../lib/desktop";
import { chooseCountry, chosenCountry, COUNTRIES, detectCountry, type CountryCode } from "../lib/emergency";
import { displayName } from "../lib/format";
import { getPosition, locationPermission } from "../lib/geo";
import { enablePush, getPushState, isAndroid, isIOS, isStandalone, type PushState } from "../lib/push";
import { navigate } from "../lib/router";
import { beep } from "../lib/siren";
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
  const { age, consents, profile, userId, email, setProfile, toast } = useApp();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [push, setPush] = useState<PushState | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  const [autoLaunch, setAutoLaunch] = useState<boolean | null>(null);
  const [tested, setTested] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [country, setCountry] = useState<CountryCode | "">(() => chosenCountry() ?? "");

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

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await removeAccount();
    } catch (e) {
      toast(api.errorMessage(e), "error");
      setDeleting(false);
      setDeleteOpen(false);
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
          <TriggerButton compact mode={mode} label={tested ? "OK !" : "Essai"} sublabel="Test"
            onTrigger={() => { setTested(true); beep(1200, 150); window.setTimeout(() => setTested(false), 1500); }} />
          {tested && <span className="ok"><Icon name="check" size={16} /> Geste reconnu</span>}
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Mon profil</h3>
        <div className="row gap">
          <Avatar name={displayName(name)} size={46} />
          <div className="grow">
            <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)}
              onBlur={saveName} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
            <span className="muted small">
              {isParentMadeAccount(email) ? "Compte créé par ton parent" : email}{age?.age ? ` · ${age.age} ans` : ""}
            </span>
          </div>
        </div>
      </section>

      {!(age?.age && age.age < 18) && (
        <button className="group-card spring" onClick={() => navigate("/enfants")}>
          <Icon name="users" />
          <span className="grow">
            <strong>Mes enfants</strong>
            <span className="muted small">{consents.length > 0 ? "Une demande attend ta réponse" : "Ajouter un enfant ou gérer ton accord"}</span>
          </span>
          <Icon name="right" />
        </button>
      )}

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
              <p className="muted small">{APP_NAME} s'ouvre avec Windows pour ne rater aucune alerte.</p>
            </div>
            <input type="checkbox" className="switch" checked={autoLaunch}
              onChange={async (e) => setAutoLaunch(await desktop!.setAutoLaunch(e.target.checked))} />
          </label>
        )}

        <p className="hint">
          Important : sur téléphone, une application web ne peut pas sonner en mode silencieux ni en « Ne pas déranger ».
          Ajoute {APP_NAME} aux exceptions de « Ne pas déranger » si ton téléphone le permet.
        </p>
      </section>

      {!isDesktop() && (
        <section className="card">
          <h3 className="card-title">Installer {APP_NAME}</h3>
          {isIOS() && !isStandalone() && (
            <ol className="steps-list">
              <li>Ouvre ce site dans <strong>Safari</strong>.</li>
              <li>Touche le bouton <strong>Partager</strong> (carré avec une flèche).</li>
              <li>Choisis <strong>« Sur l'écran d'accueil »</strong>, puis ouvre {APP_NAME} depuis l'icône.</li>
            </ol>
          )}
          {isAndroid() && !isStandalone() && (
            <ol className="steps-list">
              <li>Ouvre le menu <strong>⋮</strong> de Chrome.</li>
              <li>Choisis <strong>« Installer l'application »</strong> ou « Ajouter à l'écran d'accueil ».</li>
            </ol>
          )}
          {isStandalone() && <p className="ok"><Icon name="check" size={16} /> {APP_NAME} est installé sur cet appareil.</p>}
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
          Ta position n'est envoyée <strong>que pendant une alerte</strong>, aux membres du groupe alerté, et elle est
          effacée automatiquement au bout de 7 jours. La carte et les itinéraires passent par des services extérieurs
          (OpenStreetMap, Google, Apple, Waze).
        </p>
        <p className="muted small">
          Le code de {APP_NAME} est public : chacun peut vérifier ce que fait l'appli. Tes données, elles, restent privées.
        </p>
        <div className="legal-links">
          <a className="link" href="#/legal/confidentialite">Confidentialité</a>
          <a className="link" href="#/legal/conditions">Conditions</a>
          <a className="link" href="#/legal/mentions">Mentions légales</a>
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">Numéros d'urgence</h3>
        <label className="label" htmlFor="country">Pays</label>
        <select id="country" className="input" value={country} onChange={(e) => {
          const c = e.target.value as CountryCode | "";
          chooseCountry(c || null);
          setCountry(c);
        }}>
          <option value="">Automatique ({COUNTRIES[detectCountry()].name})</option>
          {Object.entries(COUNTRIES).map(([code, c]) => <option key={code} value={code}>{c.name}</option>)}
        </select>
        <EmergencyNumbers />
      </section>

      <button className="btn ghost spring" onClick={() => setLogoutOpen(true)}>
        <Icon name="logout" size={18} /> Se déconnecter
      </button>
      <button className="btn danger-outline spring" onClick={() => setDeleteOpen(true)}>
        <Icon name="trash" size={18} /> Supprimer mon compte
      </button>
      <p className="muted small center-text" style={{ marginTop: 14 }}>{APP_NAME} v{APP_VERSION}</p>

      <Confirm open={logoutOpen} title="Se déconnecter ?" confirmLabel="Se déconnecter" danger
        text={`Tu ne recevras plus les alertes sur cet appareil tant que tu ne te reconnectes pas.${isParentMadeAccount(email) ? " Pour revenir, il faudra un nouveau code de ton parent." : ""}`}
        onClose={() => setLogoutOpen(false)}
        onConfirm={signOut} />

      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Supprimer ton compte ?">
        <p>
          Ton profil, tes alertes, tes réponses et tes appareils seront <strong>effacés tout de suite et définitivement</strong>.
          Tes proches ne pourront plus te prévenir ni recevoir tes alertes.
        </p>
        <p className="muted small">
          Un groupe que tu as créé passe à un autre membre. S'il n'y a personne d'autre, il est supprimé.
        </p>
        <button className="btn ghost spring" onClick={() => setDeleteOpen(false)}>Garder mon compte</button>
        {deleting ? <p className="muted center-text">Suppression…</p>
          : <HoldButton className="danger-outline" onDone={deleteAccount}>Maintiens pour supprimer définitivement</HoldButton>}
      </Sheet>
    </div>
  );
}
