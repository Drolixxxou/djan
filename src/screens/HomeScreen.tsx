import { useEffect, useState } from "react";
import { GroupPanel } from "../components/GroupPanel";
import { Header } from "../components/Header";
import { Icon, type IconName } from "../components/Icon";
import { TriggerButton } from "../components/TriggerButton";
import { EmergencyNumbers, EmergencyReminder, Sheet } from "../components/ui";
import { errorMessage } from "../lib/api";
import { sendAlert } from "../lib/alertFlow";
import { displayName, timeAgo } from "../lib/format";
import { locationPermission } from "../lib/geo";
import { getPushState, type PushState } from "../lib/push";
import { navigate } from "../lib/router";
import { useScene } from "../lib/scene";
import { unlockAudio } from "../lib/siren";
import { useApp } from "../lib/store";
import { TRIGGER_LABELS } from "../lib/types";

function Notice({ icon, to, title, text }: { icon: IconName; to: string; title: string; text: string }) {
  return (
    <button className="group-card spring" onClick={() => navigate(to)}>
      <Icon name={icon} />
      <span className="grow"><strong>{title}</strong><span className="muted small">{text}</span></span>
      <Icon name="right" />
    </button>
  );
}

export function HomeScreen() {
  const { age, consents, profile, userId, groups, groupsLoaded, activeAlerts, alertsOk, names, selectedGroupId, setSelectedGroupId,
    refreshAlerts } = useApp();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [geo, setGeo] = useState<string | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    getPushState().then(setPush);
    locationPermission().then(setGeo);
    const t = window.setInterval(() => tick((x) => x + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  const mode = profile?.trigger_mode ?? "long_press";
  const group = groups.find((g) => g.id === selectedGroupId) ?? null;
  const mine = activeAlerts.find((a) => a.sender_id === userId);
  const others = activeAlerts.filter((a) => a.sender_id !== userId);

  const trigger = async () => {
    if (!group || sending) return;
    unlockAudio();
    setSending(true);
    try {
      const a = await sendAlert(group.id);
      refreshAlerts();
      navigate(`/alert/${a.id}`);
    } catch (e) {
      setFailed(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const healthOk = push === "on" && (geo === "granted" || geo === "unsupported");
  const known = alertsOk !== null && push !== null && geo !== null;
  const alerting = others.length > 0 || !!mine;
  useScene(alerting ? "alerte" : "accueil");

  const title = alerting ? "Alerte en cours"
    : !known ? "Vérification…"
    : !alertsOk ? "Pas de connexion"
    : !healthOk ? "Presque prêt"
    : "Tout est calme";
  const todo = push === "on" ? "Position à autoriser" : "Notifications à activer";

  return (
    <div className="screen home">
      <Header />

      <div className="home-notices">
      {others.map((a) => (
        <button key={a.id} className="alert-banner spring" onClick={() => navigate(`/alert/${a.id}`)}>
          <span className="ab-pulse" />
          <span className="grow">
            <strong>{displayName(names[a.sender_id])} a besoin d'aide !</strong>
            <span>{groups.find((g) => g.id === a.group_id)?.name ?? "Groupe"}, {timeAgo(a.created_at)}</span>
          </span>
          <Icon name="right" />
        </button>
      ))}

      {mine && (
        <button className="alert-banner mine spring" onClick={() => navigate(`/alert/${mine.id}`)}>
          <span className="ab-pulse" />
          <span className="grow">
            <strong>Ton alerte est en cours</strong>
            <span>Position partagée, {timeAgo(mine.created_at)}</span>
          </span>
          <Icon name="right" />
        </button>
      )}
      </div>

      <section className="home-main">
        {groupsLoaded && groups.length === 0 ? (
          <>
            <h1>Crée ton premier groupe</h1>
            <p className="home-txt">Pour alerter ta famille, il faut d'abord un groupe. Crée-le, ou rejoins celui d'un proche avec son code.</p>
            <div className="row gap">
              <button className="btn primary spring" onClick={() => navigate("/groups?new=1")}><Icon name="plus" size={20} /> Créer</button>
              <button className="btn outline spring" onClick={() => navigate("/groups?join=1")}><Icon name="login" size={20} /> Rejoindre</button>
            </div>
            <EmergencyReminder className="home-sos" />
          </>
        ) : (
          <>
            <h1 aria-live="polite">{title}</h1>
            {!alerting && alertsOk === false && <p className="home-txt">On ne peut pas vérifier les alertes. Regarde ton réseau.</p>}
            {title === "Presque prêt" && <button className="link" onClick={() => navigate("/settings")}>{todo}</button>}
            {groups.length > 1 ? (
              <div className="chips" role="radiogroup" aria-label="Groupe à alerter">
                {groups.map((g) => (
                  <button key={g.id} role="radio" aria-checked={g.id === group?.id}
                    className={`chip spring ${g.id === group?.id ? "on" : ""}`} onClick={() => setSelectedGroupId(g.id)}>
                    {g.name} <span className="chip-count">{g.member_count}</span>
                  </button>
                ))}
              </div>
            ) : group && <p className="home-txt">Ton alerte part au groupe {group.name}.</p>}
            <div className="trigger-zone">
              <TriggerButton mode={mode} onTrigger={trigger} disabled={!group || sending} label={sending ? "Envoi…" : "Alerte"} />
            </div>
            <p className="home-hint">{TRIGGER_LABELS[mode].hint}</p>
            <EmergencyReminder className="home-sos" />
          </>
        )}
      </section>

      <aside className="home-side">
        {consents.length > 0 && (
          <Notice icon="users" to="/enfants" title={`${displayName(consents[0].child_name)} attend ton accord`} text="Touche ici pour répondre." />
        )}
        {age?.status === "unknown" && <Notice icon="info" to="/age" title="Indique ton âge" text="La loi nous demande de le savoir. Ça prend 10 secondes." />}
        {(age?.status === "none" || age?.status === "refused") && (
          <Notice icon="info" to="/age" title="Demande l'accord d'un parent" text="Il est obligatoire avant 15 ans." />
        )}
        {age?.status === "pending" && <Notice icon="clock" to="/age" title="On attend l'accord de ton parent" text="Tu peux lui renvoyer le lien ici." />}
        {group && <GroupPanel group={group} />}
        {push !== null && geo !== null && (
          <button className={`status-line spring ${healthOk ? "" : "todo"}`} onClick={() => navigate("/settings")}>
            <Icon name={healthOk ? "check" : "warning"} size={24} />
            {healthOk ? (geo === "granted" ? "Notifications et position activées" : "Notifications activées") : todo}
          </button>
        )}
      </aside>

      <Sheet open={!!failed} onClose={() => setFailed(null)} title="L'alerte n'est pas partie">
        <p className="error" style={{ marginBottom: 12 }}>{failed}</p>
        <p className="muted" style={{ marginBottom: 14 }}>Si tu es en danger, appelle directement les secours :</p>
        <EmergencyNumbers />
        <button className="btn primary big spring" style={{ marginTop: 16 }} onClick={() => { setFailed(null); trigger(); }}>
          Réessayer l'alerte
        </button>
      </Sheet>
    </div>
  );
}
