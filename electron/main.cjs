// Djan — application PC (Windows). Elle affiche la même application que le
// site, reste dans la zone de notification (près de l'horloge) et sonne
// quand une alerte arrive, même fenêtre fermée.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { autoUpdater } = require("electron-updater");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.setAppUserModelId("app.tocsin.desktop");

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const ICON = path.join(__dirname, "assets", "icon.png");
const TRAY_ICON = path.join(__dirname, "assets", "tray.png");
const LOGIN_ARGS = ["--hidden"];
let win = null;
let tray = null;
let quitting = false;
let alerting = false;
let updateReady = false;

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow(startHidden) {
  win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 380,
    minHeight: 620,
    show: !startHidden,
    title: "Djan",
    icon: ICON,
    backgroundColor: "#000A05",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // le temps réel continue fenêtre cachée
    },
  });

  win.loadFile(path.join(__dirname, "..", "dist-desktop", "index.html"));

  // Fermer la fenêtre = la cacher (Djan continue d'écouter les alertes)
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });

  // Les liens (Google Maps, Waze, téléphone…) s'ouvrent dans les applis du PC
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|tel|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("file://")) {
      e.preventDefault();
      if (/^(https?|tel|mailto):/i.test(url)) shell.openExternal(url);
    }
  });
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip("Djan — à l'écoute des alertes");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Ouvrir Djan", click: showWindow },
    { type: "separator" },
    { label: "Quitter Djan", click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on("click", showWindow);
}

// Premier lancement : démarrage automatique avec Windows activé par défaut
function firstRunSetup() {
  const flag = path.join(app.getPath("userData"), "first-run-done");
  if (fs.existsSync(flag)) return;
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: LOGIN_ARGS });
  try { fs.writeFileSync(flag, "1"); } catch { /* ignore */ }
}

ipcMain.on("notify", (_e, { title, body, route, urgent }) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({
    title: String(title ?? "Djan"),
    body: String(body ?? ""),
    icon: ICON,
    urgency: urgent ? "critical" : "normal",
    timeoutType: urgent ? "never" : "default",
  });
  n.on("click", () => {
    showWindow();
    if (route) win?.webContents.send("navigate", String(route));
  });
  n.show();
});

ipcMain.on("attention", () => {
  if (!win) return;
  showWindow();
  win.flashFrame(true);
  win.setAlwaysOnTop(true, "screen-saver");
  setTimeout(() => win && win.setAlwaysOnTop(false), 10000);
});

// Mise à jour automatique : la nouvelle version se télécharge seule, puis
// s'installe quand la fenêtre est fermée et qu'aucune alerte n'est en cours.
// L'app redémarre alors cachée, près de l'horloge.
const HIDDEN_FLAG = () => path.join(app.getPath("userData"), "restart-hidden");

function installUpdate() {
  if (!updateReady || alerting || !win || win.isVisible()) return;
  updateReady = false;
  try { fs.writeFileSync(HIDDEN_FLAG(), "1"); } catch { /* ignore */ }
  quitting = true;
  autoUpdater.quitAndInstall(true, true);
}

function takeHiddenFlag() {
  if (!fs.existsSync(HIDDEN_FLAG())) return false;
  try { fs.unlinkSync(HIDDEN_FLAG()); } catch { /* ignore */ }
  return true;
}

function setupUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.on("update-downloaded", () => { updateReady = true; installUpdate(); });
  autoUpdater.on("error", (e) => console.warn("mise à jour", e?.message));
  const check = () => autoUpdater.checkForUpdates().catch(() => { /* hors ligne : on réessaiera */ });
  check();
  setInterval(check, 60 * 60 * 1000);
  setInterval(installUpdate, 60 * 1000);
}

ipcMain.on("busy", (_e, on) => { alerting = !!on; });

ipcMain.handle("autolaunch:get", () => app.getLoginItemSettings({ args: LOGIN_ARGS }).openAtLogin);
ipcMain.handle("autolaunch:set", (_e, on) => {
  app.setLoginItemSettings({ openAtLogin: !!on, args: LOGIN_ARGS });
  return app.getLoginItemSettings({ args: LOGIN_ARGS }).openAtLogin;
});

app.on("second-instance", showWindow);
app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", (e) => e.preventDefault());

app.whenReady().then(() => {
  // Localisation et notifications autorisées ; tout le reste refusé
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(["geolocation", "notifications"].includes(permission));
  });
  // Les cartes OpenStreetMap demandent une application identifiable
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["https://tile.openstreetmap.org/*"] },
    (details, cb) => {
      details.requestHeaders["User-Agent"] = `Djan-Desktop/${app.getVersion()} (application familiale open source)`;
      cb({ requestHeaders: details.requestHeaders });
    },
  );

  firstRunSetup();
  const hidden = takeHiddenFlag() || process.argv.includes("--hidden");
  createWindow(hidden);
  createTray();
  setupUpdates();
});
