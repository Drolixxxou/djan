/* Tocsin — service worker : notifications push + fonctionnement hors ligne minimal. */
const CACHE = "tocsin-v1";
const SCOPE = self.registration.scope;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([SCOPE, SCOPE + "manifest.webmanifest"]).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Réseau d'abord, cache en secours (pour que l'appli s'ouvre même sans réseau)
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && (req.mode === "navigate" || url.pathname.includes("/assets/") || url.pathname.includes("/icons/"))) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (e) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === "navigate") {
        const shell = await caches.match(SCOPE);
        if (shell) return shell;
      }
      throw e;
    }
  })());
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Tocsin", body: event.data ? event.data.text() : "" }; }
  const isAlert = d.kind === "alert";
  event.waitUntil((async () => {
    await self.registration.showNotification(d.title || "Tocsin", {
      body: d.body || "",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      requireInteraction: isAlert,
      vibrate: isAlert ? [800, 200, 800, 200, 800, 200, 1500] : [200],
      icon: SCOPE + "icons/icon-192.png",
      badge: SCOPE + "icons/badge-96.png",
      data: { url: d.url || "#/" },
      silent: false,
    });
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    wins.forEach((c) => c.postMessage({ type: "push", payload: d }));
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "#/", SCOPE).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of wins) {
      if (c.url.startsWith(SCOPE) && "focus" in c) {
        await c.focus();
        c.postMessage({ type: "navigate", url: target });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
