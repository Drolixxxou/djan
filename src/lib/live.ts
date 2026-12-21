import type { Alert, AlertResponse } from "./types";

// Petit bus d'événements : le temps réel Supabase arrive à un seul endroit
// (le fournisseur d'état) puis est redistribué aux écrans intéressés.
type Events = {
  alert: Alert;
  response: AlertResponse;
  groups: void;
};

type Handler<T> = (payload: T) => void;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const handlers = new Map<keyof Events, Set<Handler<any>>>();

export function on<K extends keyof Events>(event: K, fn: Handler<Events[K]>) {
  let set = handlers.get(event);
  if (!set) { set = new Set(); handlers.set(event, set); }
  set.add(fn);
  return () => { set!.delete(fn); };
}

export function emit<K extends keyof Events>(event: K, payload: Events[K]) {
  handlers.get(event)?.forEach((fn) => fn(payload));
}

// Heure locale de déclenchement, pour un compte à rebours insensible
// au décalage d'horloge entre le téléphone et le serveur.
export const sentAtLocal = new Map<string, number>();
