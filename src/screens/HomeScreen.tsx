import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { TriggerButton } from "../components/TriggerButton";
import { EmergencyNumbers, Sheet, Tile } from "../components/ui";
import { errorMessage } from "../lib/api";
import { sendAlert } from "../lib/alertFlow";
import { displayName, timeAgo } from "../lib/format";
import { locationPermission } from "../lib/geo";
import { getPushState, type PushState } from "../lib/push";
import { navigate } from "../lib/router";
import { unlockAudio } from "../lib/siren";
import { useApp } from "../lib/store";
import { TRIGGER_LABELS } from "../lib/types";

export function HomeScreen() {
  const { profile, userId, groups, groupsLoaded, activeAlerts, names, selectedGroupId, setSelectedGroupId,
    refreshAlerts, pendingCounts } = useApp();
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
  const pending = Object.values(pendingCounts).reduce((a, b) => a + b, 0);
  const lastAlert = activeAlerts[0];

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

  return (
    <div className="screen">
      <Header />

      {others.map((a) => (
        <button key={a.id} className="alert-banner spring" onClick={() => navigate(`/alert/${a.id}`)}>
          <span className="ab-pulse" />
          <span className="grow">
            <strong>{displayName(names[a.sender_id])} a besoin d'aide !</strong>
            <span>{groups.find((g) => g.id === a.group_id)?.name ?? "Groupe"} · {timeAgo(a.created_at)}</span>
          </span>
          <Icon name="right" />
        </button>
      ))}

      {mine && (
        <button className="alert-banner mine spring" onClick={() => navigate(`/alert/${mine.id}`)}>
          <span className="ab-pulse" />
          <span className="grow">
            <strong>Ton alerte est en cours</strong>
            <span>Position partagée · {timeAgo(mine.created_at)}</span>
          </span>
          <Icon name="right" />
        </button>
      )}

      <section className="hero-card">
        {groupsLoaded && groups.length === 0 ? (
          <div className="no-group">
            <h2>Crée ton premier groupe</h2>
            <p className="muted">Pour alerter ta famille, il faut d'abord un groupe. Crée-le ou rejoins celui d'un proche avec son code.</p>
            <div className="row gap">
              <button className="btn primary spring grow" onClick={() => navigate("/groups?new=1")}>
                <Icon name="plus" size={18} /> Créer
              </button>
              <button className="btn ghost spring grow" onClick={() => navigate("/groups?join=1")}>
                <Icon name="login" size={18} /> Rejoindre
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="target-row">
              <span className="muted small">Alerter</span>
              <div className="chips" role="radiogroup" aria-label="Groupe à alerter">
                {groups.map((g) => (
                  <button key={g.id} role="radio" aria-checked={g.id === group?.id}
                    className={`chip spring ${g.id === group?.id ? "on" : ""}`} onClick={() => setSelectedGroupId(g.id)}>
                    {g.name}
                    <span className="chip-count">{g.member_count}</span>
                  </button>
                ))}
              </div>
            </div>
            <TriggerButton mode={mode} onTrigger={trigger} disabled={!group || sending}
              label={sending ? "ENVOI…" : "ALERTE"} sublabel={group ? group.name.toUpperCase() : undefined} />
            <p className="trigger-hint">
              <Icon name="hand" size={16} /> {TRIGGER_LABELS[mode].hint}
            </p>
          </>
        )}
      </section>

      <div className="tiles">
        <Tile icon="users" title="Groupes" value={groups.length}
          sub={pending > 0 ? `${pending} demande${pending > 1 ? "s" : ""} à valider` : "Gérer mes groupes"}
          badge={pending} onClick={() => navigate("/groups")} />
        <Tile icon="clock" title="Historique" value={activeAlerts.length > 0 ? `${activeAlerts.length} en cours` : "Calme"}
          sub={lastAlert ? timeAgo(lastAlert.created_at) : "Aucune alerte en cours"} onClick={() => navigate("/history")} />
        <Tile icon="sliders" title="Réglages" value={TRIGGER_LABELS[mode].title} sub="Geste d'alerte"
          onClick={() => navigate("/settings")} />
        <Tile icon="shield" title="État" accent={healthOk ? "var(--green)" : "var(--amber)"}
          value={healthOk ? "Prêt" : "À vérifier"}
          sub={push === "on" ? (geo === "granted" ? "Notifs + GPS OK" : "GPS à autoriser") : "Notifs à activer"}
          onClick={() => navigate("/settings")} />
      </div>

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
