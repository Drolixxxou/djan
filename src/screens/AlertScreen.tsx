import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { MapView } from "../components/MapView";
import { Avatar, copyText, EmergencyNumbers, HoldButton, Spinner } from "../components/ui";
import * as api from "../lib/api";
import { APP_NAME, CANCEL_SECONDS } from "../config";
import { displayName, formatDateTime, timeAgo } from "../lib/format";
import { distanceMeters, formatDistance, routeLinks, watchPosition, type Position } from "../lib/geo";
import { on, sentAtLocal } from "../lib/live";
import { navigate } from "../lib/router";
import { useScene } from "../lib/scene";
import { isSirenPlaying, stopSiren } from "../lib/siren";
import { useApp } from "../lib/store";
import type { Alert, AlertResponse } from "../lib/types";

export function AlertScreen({ id }: { id: string }) {
  const { userId, ensureNames } = useApp();
  const [alert, setAlert] = useState<Alert | null | undefined>(undefined);
  const [responses, setResponses] = useState<AlertResponse[]>([]);

  const load = useCallback(async () => {
    try {
      const [a, r] = await Promise.all([api.fetchAlert(id), api.fetchResponses(id)]);
      setAlert(a);
      setResponses(r);
      if (a) ensureNames([a.sender_id, ...r.map((x) => x.user_id)]);
    } catch {
      setAlert((prev) => prev ?? null);
    }
  }, [id, ensureNames]);

  useEffect(() => {
    load();
    const offA = on("alert", (a) => { if (a.id === id) setAlert((prev) => ({ ...(prev ?? {}), ...a })); });
    const offR = on("response", (r) => {
      if (r.alert_id !== id) return;
      setResponses((list) => [...list.filter((x) => x.user_id !== r.user_id), r]);
    });
    // Filet de sécurité si le temps réel décroche
    const t = window.setInterval(load, 15000);
    return () => { offA(); offR(); window.clearInterval(t); };
  }, [id, load]);

  if (alert === undefined) return <div className="screen center"><Spinner /></div>;
  if (alert === null) {
    return (
      <div className="screen center">
        <p className="muted">Cette alerte est introuvable ou tu n'y as pas accès.</p>
        <button className="btn ghost spring" onClick={() => navigate("/")}>Retour à l'accueil</button>
      </div>
    );
  }
  return alert.sender_id === userId
    ? <SenderView alert={alert} responses={responses} />
    : <ResponderView alert={alert} responses={responses} />;
}

// ------------------------------------------------------------------
// Vue de la personne qui a déclenché l'alerte
// ------------------------------------------------------------------
function SenderView({ alert, responses }: { alert: Alert; responses: AlertResponse[] }) {
  const { groups, names, toast, refreshAlerts } = useApp();
  const group = groups.find((g) => g.id === alert.group_id);
  const start = useMemo(() => {
    const local = sentAtLocal.get(alert.id);
    if (local) return local;
    // Sinon, on se base sur l'heure serveur
    return new Date(alert.cancel_deadline).getTime() - CANCEL_SECONDS * 1000;
  }, [alert.id, alert.cancel_deadline]);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  const remaining = Math.max(0, CANCEL_SECONDS - (now - start) / 1000);
  const inCountdown = alert.status === "active" && remaining > 0;
  useScene(alert.status !== "active" ? "calme" : inCountdown ? "annuler" : "alerte");

  const cancel = async () => {
    setBusy(true);
    try {
      await api.cancelAlert(alert.id);
      toast("Alerte annulée. Tes proches sont prévenus que c'était une fausse alerte.", "success");
      refreshAlerts();
    } catch (e) {
      toast(api.errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const end = async () => {
    try {
      await api.endAlert(alert.id);
      toast("Alerte terminée. Tes proches sont prévenus.", "success");
      refreshAlerts();
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  if (alert.status !== "active") {
    return (
      <div className="screen alert-screen calm">
        <div className="done-icon"><Icon name="check" size={44} stroke={3} /></div>
        <h1>{alert.status === "cancelled" ? "Alerte annulée" : "Alerte terminée"}</h1>
        <p className="muted center-text">
          {alert.status === "cancelled"
            ? "Tes proches ont reçu « fausse alerte, tout va bien »."
            : "Tes proches ont été prévenus que tout est terminé."}
        </p>
        <p className="muted small center-text">{formatDateTime(alert.created_at)}, {group?.name}</p>
        <button className="btn primary big spring" onClick={() => navigate("/")}>Retour à l'accueil</button>
      </div>
    );
  }

  if (inCountdown) {
    const pct = remaining / CANCEL_SECONDS;
    return (
      <div className="screen alert-screen countdown">
        <div className="cd-text">
          <h1>Tes proches sont prévenus</h1>
          <p>
            L'alerte est partie vers <strong>{group?.name ?? "ton groupe"}</strong>. Sans annulation, elle reste active et ta
            position est partagée en direct.
          </p>
        </div>
        <div className="ring" role="timer" aria-label={`${Math.ceil(remaining)} secondes pour annuler`}>
          <svg viewBox="0 0 200 200">
            <circle cx="100" cy="100" r="88" className="ring-bg" />
            <circle cx="100" cy="100" r="88" className="ring-fg" pathLength="100"
              style={{ strokeDashoffset: 100 - pct * 100 }} />
          </svg>
          <span className="ring-num">{Math.ceil(remaining)}</span>
        </div>
        <button className="btn cancel-btn big spring" disabled={busy} onClick={cancel}>
          Annuler l'alerte
        </button>
      </div>
    );
  }

  const coming = responses.filter((r) => r.status === "coming");
  const seen = responses.filter((r) => r.status === "seen");
  const posAge = alert.position_at ? (now - new Date(alert.position_at).getTime()) / 1000 : null;

  return (
    <div className="screen alert-screen active-mine">
      <div className="alert-head">
        <small>{group?.name}, {timeAgo(alert.created_at, now)}</small>
        <h1>Ton alerte est active</h1>
      </div>

      <div className="card status-card">
        <div className="row gap">
          <Icon name="pin" />
          <div className="grow">
            {alert.lat != null ? (
              <>
                <strong>Position partagée en direct</strong>
                <p className="muted small">
                  Précision {Math.round(alert.accuracy ?? 0)} m, mise à jour {timeAgo(alert.position_at, now)}
                  {posAge != null && posAge > 60 && " — garde l'appli ouverte"}
                </p>
              </>
            ) : (
              <>
                <strong>Recherche de ta position…</strong>
                <p className="muted small">Autorise la localisation et garde l'appli ouverte.</p>
              </>
            )}
          </div>
        </div>
        <p className="hint">Garde {APP_NAME} ouvert à l'écran : ta position continue d'être envoyée.</p>
      </div>

      <div className="card">
        <h3 className="card-title">Tes proches</h3>
        {coming.length === 0 && seen.length === 0 && <p className="muted small">Personne n'a encore répondu…</p>}
        {coming.map((r) => (
          <div key={r.user_id} className="person">
            <Avatar name={displayName(names[r.user_id])} size={36} />
            <span className="grow">{displayName(names[r.user_id])}</span>
            <span className="tag green"><Icon name="navigation" size={14} /> arrive</span>
          </div>
        ))}
        {seen.map((r) => (
          <div key={r.user_id} className="person">
            <Avatar name={displayName(names[r.user_id])} size={36} />
            <span className="grow">{displayName(names[r.user_id])}</span>
            <span className="tag"><Icon name="eye" size={14} /> a vu</span>
          </div>
        ))}
      </div>

      <h3 className="section-title">Appeler les secours</h3>
      <EmergencyNumbers />

      <HoldButton className="end-btn" ms={2000} onDone={end}>Maintiens pour terminer l'alerte</HoldButton>
      <button className="btn outline spring" onClick={() => navigate("/")}>Retour à l'accueil</button>
    </div>
  );
}

// ------------------------------------------------------------------
// Vue des proches qui reçoivent l'alerte
// ------------------------------------------------------------------
function ResponderView({ alert, responses }: { alert: Alert; responses: AlertResponse[] }) {
  const { userId, names, groups, toast } = useApp();
  const [me, setMe] = useState<Position | null>(null);
  const [siren, setSiren] = useState(isSirenPlaying());
  const [now, setNow] = useState(Date.now());
  const seenSent = useRef(false);
  const name = displayName(names[alert.sender_id]);
  const group = groups.find((g) => g.id === alert.group_id);
  const myResponse = responses.find((r) => r.user_id === userId);
  const active = alert.status === "active";
  useScene(active ? "alerte" : "calme");

  useEffect(() => {
    const t = window.setInterval(() => { setNow(Date.now()); setSiren(isSirenPlaying()); }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!active || seenSent.current) return;
    seenSent.current = true;
    api.respondAlert(alert.id, "seen").catch(() => {});
  }, [active, alert.id]);

  // Ma position (pour la distance), seulement si déjà autorisée
  useEffect(() => {
    if (!active) return;
    return watchPosition(setMe);
  }, [active]);

  useEffect(() => { if (!active) stopSiren(); }, [active]);

  const coming = async () => {
    stopSiren();
    if (myResponse?.status === "coming") return;
    try {
      await api.respondAlert(alert.id, "coming");
      toast(`${name} et le groupe savent que tu arrives.`, "success");
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  const hasPos = alert.lat != null && alert.lng != null;
  const showMap = active || hasPos;
  const links = hasPos ? routeLinks(alert.lat!, alert.lng!) : null;
  const dist = hasPos && me ? distanceMeters(me, { lat: alert.lat!, lng: alert.lng! }) : null;
  const posAge = alert.position_at ? (now - new Date(alert.position_at).getTime()) / 1000 : null;
  const lost = active && posAge != null && posAge > 60;
  const comingList = responses.filter((r) => r.status === "coming" && r.user_id !== userId);

  const copy = async () => {
    if (!hasPos || !links) return;
    const ok = await copyText(`Position de ${name} (${APP_NAME}) : ${alert.lat!.toFixed(6)}, ${alert.lng!.toFixed(6)}\n${links.plain}`);
    toast(ok ? "Position copiée." : "Impossible de copier.", ok ? "success" : "error");
    if (active) coming();
  };

  return (
    <div className={`screen alert-screen ${showMap ? "with-map" : ""}`}>
      <div className="alert-head">
        <small>Alerte {group?.name}, {timeAgo(alert.created_at, now)}</small>
        <h1>{active ? `${name} a besoin d'aide` : alert.status === "cancelled" ? "Fausse alerte" : "Alerte terminée"}</h1>
      </div>

      {showMap && (
        <div className="alert-map">
          <MapView target={hasPos ? { lat: alert.lat!, lng: alert.lng!, accuracy: alert.accuracy } : null} me={me} label={name} />
          <div className="pos-line">
            {hasPos ? (
              <>
                {dist != null && <strong>À {formatDistance(dist)}</strong>}
                <span className={lost ? "warn" : ""}>
                  {lost ? "Signal perdu, dernière position " : active ? "Mise à jour " : "Dernière position "}
                  {timeAgo(alert.position_at, now)}, à {Math.round(alert.accuracy ?? 0)} m près
                </span>
                {alert.battery != null && <span><Icon name="battery" size={16} /> {alert.battery} %</span>}
              </>
            ) : <span>En attente de la position de {name}…</span>}
          </div>
        </div>
      )}

      <div className="alert-act">
        {!active && (
          <div className="card calm-card">
            <Icon name="check" />
            <span>
              {alert.status === "cancelled" ? `${name} a annulé. Tout va bien.` : `${name} a terminé l'alerte.`}
              {!hasPos && " Aucune position : jamais reçue, ou effacée après 7 jours."}
            </span>
          </div>
        )}

        {active && (
          <>
            <button className={`btn big spring ${myResponse?.status === "coming" ? "success-soft" : "success"}`} onClick={coming}>
              {myResponse?.status === "coming" ? "Tu as indiqué que tu arrives" : "J'y vais"}
            </button>
            {siren && (
              <button className="btn outline spring" onClick={() => { stopSiren(); setSiren(false); }}>
                <Icon name="volumeOff" size={20} /> Couper la sirène
              </button>
            )}
            {comingList.length > 0 && (
              <p>
                <strong>{comingList.map((r) => displayName(names[r.user_id])).join(", ")}</strong> {comingList.length > 1 ? "arrivent" : "arrive"} aussi.
              </p>
            )}
            <p className="safety"><strong>Appelle les secours et ne te mets pas en danger.</strong> N'y va que si c'est sans risque pour toi.</p>
          </>
        )}
        <EmergencyNumbers />

        {active && (
          <>
            <h3 className="section-title">Ouvrir l'itinéraire</h3>
            <div className="route-grid">
              <a className={`route spring ${links ? "" : "disabled"}`} href={links?.google} target="_blank" rel="noreferrer" onClick={coming}>
                <span className="route-logo">G</span>Google Maps
              </a>
              <a className={`route spring ${links ? "" : "disabled"}`} href={links?.apple} target="_blank" rel="noreferrer" onClick={coming}>
                <span className="route-logo"><Icon name="pin" size={18} /></span>Apple Plans
              </a>
              <a className={`route spring ${links ? "" : "disabled"}`} href={links?.waze} target="_blank" rel="noreferrer" onClick={coming}>
                <span className="route-logo">W</span>Waze
              </a>
              <button className="route spring" disabled={!links} onClick={copy}>
                <span className="route-logo"><Icon name="copy" size={17} /></span>Copier
              </button>
            </div>
          </>
        )}
        <button className="btn outline spring" onClick={() => { stopSiren(); navigate("/"); }}>Retour à l'accueil</button>
      </div>
    </div>
  );
}
