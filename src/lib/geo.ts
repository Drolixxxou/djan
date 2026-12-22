export interface Position {
  lat: number;
  lng: number;
  accuracy: number;
  at: number;
}

const LAST_KEY = "tocsin-last-position";

export const geoSupported = () => "geolocation" in navigator;

function toPosition(p: GeolocationPosition): Position {
  return { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), at: p.timestamp };
}

export function rememberPosition(p: Position) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify(p)); } catch { /* stockage plein */ }
}

/** Efface la dernière position gardée sur l'appareil (déconnexion, compte supprimé). */
export function forgetPosition() {
  localStorage.removeItem(LAST_KEY);
}

/** Dernière position connue si elle a moins de `maxAgeMs`. */
export function lastKnownPosition(maxAgeMs = 2 * 60 * 1000): Position | null {
  try {
    const p = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as Position | null;
    if (p && Date.now() - p.at < maxAgeMs) return p;
  } catch { /* ignore */ }
  return null;
}

export function getPosition(opts: PositionOptions = {}): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!geoSupported()) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition(
      (p) => { const pos = toPosition(p); rememberPosition(pos); resolve(pos); },
      reject,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000, ...opts },
    );
  });
}

export function watchPosition(onPos: (p: Position) => void, onError?: (e: GeolocationPositionError) => void) {
  if (!geoSupported()) return () => {};
  const id = navigator.geolocation.watchPosition(
    (p) => { const pos = toPosition(p); rememberPosition(pos); onPos(pos); },
    (e) => onError?.(e),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

export async function locationPermission(): Promise<PermissionState | "unsupported"> {
  if (!geoSupported()) return "unsupported";
  try {
    const s = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    return s.state;
  } catch {
    return "prompt";
  }
}

/** Distance en mètres entre deux points (formule de haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number) {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace(".", ",")} km`;
}

export async function batteryLevel(): Promise<number | null> {
  try {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
    if (!nav.getBattery) return null;
    const b = await nav.getBattery();
    return Math.round(b.level * 100);
  } catch {
    return null;
  }
}

export function routeLinks(lat: number, lng: number) {
  const ll = `${lat},${lng}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`,
    apple: `https://maps.apple.com/?daddr=${ll}&dirflg=d`,
    waze: `https://waze.com/ul?ll=${ll}&navigate=yes`,
    plain: `https://www.google.com/maps/search/?api=1&query=${ll}`,
  };
}
