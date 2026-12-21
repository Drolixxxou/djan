import * as api from "./api";
import { batteryLevel, getPosition, lastKnownPosition } from "./geo";
import { sentAtLocal } from "./live";
import type { Alert } from "./types";

/**
 * Déclenche l'alerte TOUT DE SUITE (sans attendre le GPS), avec la dernière
 * position connue si elle est récente, puis envoie une position précise dès
 * qu'elle arrive. Les notifications partent côté serveur dès l'insertion.
 */
export async function sendAlert(groupId: string): Promise<Alert> {
  const pos = lastKnownPosition(2 * 60 * 1000);
  const battery = await Promise.race([
    batteryLevel(),
    new Promise<null>((r) => window.setTimeout(() => r(null), 250)),
  ]);
  const alert = await api.triggerAlert(groupId, pos, battery);
  sentAtLocal.set(alert.id, Date.now());

  getPosition({ timeout: 10000, maximumAge: 0 })
    .then((p) => api.updateAlertPosition(alert.id, p.lat, p.lng, p.accuracy, battery))
    .catch(() => { /* le suivi en direct réessaiera */ });

  return alert;
}
