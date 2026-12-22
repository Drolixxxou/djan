import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

// Politique de sécurité du contenu (ajoutée seulement au build, le mode dev
// de Vite a besoin de scripts en ligne). Seuls Supabase et les tuiles
// OpenStreetMap sont joignables.
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

const cspPlugin = (): Plugin => ({
  name: "djan-csp",
  apply: "build",
  transformIndexHtml: (html) =>
    html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
});

// Numéro de publication : l'appli ouverte le compare à version.json pour se
// recharger toute seule (src/lib/update.ts).
const build = process.env.GITHUB_SHA?.slice(0, 12) ?? String(Date.now());

const versionPlugin = (): Plugin => ({
  name: "djan-version",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build }) });
  },
});

// base "./" : le même build marche sur n'importe quel hébergeur
// (GitHub Pages, sous-dossier, ton propre site) et dans l'app PC (file://).
export default defineConfig({
  base: "./",
  plugins: [react(), cspPlugin(), versionPlugin()],
  define: { __BUILD_ID__: JSON.stringify(build), __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5173, host: true },
  build: { target: "es2020", sourcemap: false, chunkSizeWarningLimit: 900 },
});
