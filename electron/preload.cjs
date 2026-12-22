// Pont sécurisé entre la page et l'application PC (aucun accès direct au système).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tocsinDesktop", {
  platform: process.platform,
  notify: (title, body, route, urgent) => ipcRenderer.send("notify", { title, body, route, urgent }),
  attention: () => ipcRenderer.send("attention"),
  setBusy: (on) => ipcRenderer.send("busy", !!on),
  getAutoLaunch: () => ipcRenderer.invoke("autolaunch:get"),
  setAutoLaunch: (on) => ipcRenderer.invoke("autolaunch:set", !!on),
  onNavigate: (cb) => {
    const handler = (_e, route) => cb(route);
    ipcRenderer.on("navigate", handler);
    return () => ipcRenderer.removeListener("navigate", handler);
  },
});
