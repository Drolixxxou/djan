// Tocsin — application PC (Windows). Elle affiche la même application que le
// site, reste dans la zone de notification (près de l'horloge) et sonne
// quand une alerte arrive, même fenêtre fermée.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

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
    title: "Tocsin",
    icon: ICON,
    backgroundColor: "#0B0D1A",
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

  // Fermer la fenêtre = la cacher (Tocsin continue d'écouter les alertes)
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
  tray.setToolTip("Tocsin — à l'écoute des alertes");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Ouvrir Tocsin", click: showWindow },
    { type: "separator" },
    { label: "Quitter Tocsin", click: () => { quitting = true; app.quit(); } },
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
    title: String(title ?? "Tocsin"),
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
      details.requestHeaders["User-Agent"] = `Tocsin-Desktop/${app.getVersion()} (application familiale open source)`;
      cb({ requestHeaders: details.requestHeaders });
    },
  );

  firstRunSetup();
  createWindow(process.argv.includes("--hidden"));
  createTray();
});
