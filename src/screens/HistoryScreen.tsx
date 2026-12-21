import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Avatar, Empty, hashTone, Spinner } from "../components/ui";
import * as api from "../lib/api";
import { displayName, formatDateTime } from "../lib/format";
import { on } from "../lib/live";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import type { Alert } from "../lib/types";

const STATUS = {
  active: { label: "En cours", cls: "red" },
  cancelled: { label: "Fausse alerte", cls: "" },
  ended: { label: "Terminée", cls: "green" },
} as const;

export function HistoryScreen() {
  const { names, ensureNames, groups, userId } = useApp();
  const [alerts, setAlerts] = useState<Alert[] | null>(null);

  useEffect(() => {
    const load = () => api.fetchRecentAlerts(60).then((a) => {
      setAlerts(a);
      ensureNames(a.map((x) => x.sender_id));
    }).catch(() => setAlerts((p) => p ?? []));
    load();
    return on("alert", load);
  }, [ensureNames]);

  return (
    <div className="screen">
      <Header title="Historique" />
      {!alerts ? <div className="center"><Spinner /></div> : alerts.length === 0 ? (
        <Empty icon="clock" title="Aucune alerte" text="L'historique des alertes de tes groupes apparaîtra ici." />
      ) : (
        <div className="list">
          {alerts.map((a) => {
            const s = STATUS[a.status];
            const who = a.sender_id === userId ? "Toi" : displayName(names[a.sender_id]);
            return (
              <button key={a.id} className="history-item spring" onClick={() => navigate(`/alert/${a.id}`)}>
                <Avatar name={who} size={40} tone={hashTone(a.sender_id)} />
                <span className="grow">
                  <strong>{who}</strong>
                  <span className="muted small">
                    {groups.find((g) => g.id === a.group_id)?.name ?? "Groupe"} · {formatDateTime(a.created_at)}
                  </span>
                </span>
                <span className={`tag ${s.cls}`}>{s.label}</span>
                <Icon name="right" size={18} />
              </button>
            );
          })}
        </div>
      )}
      <p className="muted small center-text" style={{ marginTop: 18 }}>
        Par respect de la vie privée, les positions GPS sont effacées après 7 jours.
      </p>
    </div>
  );
}
