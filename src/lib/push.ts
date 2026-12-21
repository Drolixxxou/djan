import { VAPID_PUBLIC_KEY } from "../config";
import { savePushSubscription } from "./api";
import { isDesktop } from "./desktop";

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const isAndroid = () => /android/i.test(navigator.userAgent);

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const swSupported = () =>
  "serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !isDesktop();

export function registerServiceWorker() {
  if (!swSupported()) return;
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch((e) => console.warn("SW", e));
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function getPushState(): Promise<PushState> {
  if (isDesktop()) return "on"; // l'app PC reçoit les alertes en direct
  if (!swSupported() || !("PushManager" in window) || !("Notification" in window)) {
    return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await navigator.serviceWorker.getRegistration("./");
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "on" : "off";
  } catch {
    return "off";
  }
}

/** Demande la permission, abonne l'appareil et l'enregistre côté serveur. */
export async function enablePush(): Promise<PushState> {
  if (isDesktop()) return "on";
  if (!swSupported() || !("PushManager" in window)) {
    return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  await savePushSubscription(sub.toJSON());
  return "on";
}

/** Ré-enregistre l'abonnement existant (utile après une reconnexion). */
export async function refreshPushSubscription() {
  if (!swSupported() || !("PushManager" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await savePushSubscription(sub.toJSON());
  } catch (e) {
    console.warn("push refresh", e);
  }
}

export async function disablePushOnThisDevice() {
  if (!swSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("./");
    const sub = await reg?.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch { /* ignore */ }
}
