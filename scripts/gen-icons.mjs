// Génère toutes les icônes (PWA, iPhone, app PC, barre des tâches) à partir
// du dessin vectoriel de la cloche. Lancer : npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const bell = (color = "#FFFFFF", mark = "#E11D3A") => `
  <g fill="none" stroke="${color}" stroke-linecap="round">
    <path d="M22 34c-6 8-8 17-7 27" stroke-width="6"/>
    <path d="M10 26C2 37-1 50 1 64" stroke-width="5" opacity="0.55"/>
    <path d="M98 34c6 8 8 17 7 27" stroke-width="6"/>
    <path d="M110 26c8 11 11 24 9 38" stroke-width="5" opacity="0.55"/>
  </g>
  <circle cx="60" cy="16" r="7" fill="none" stroke="${color}" stroke-width="5"/>
  <path d="M60 21c-17 0-28 13-28 30v15c0 6-3 11-8 15-3 2-1 7 3 7h66c4 0 6-5 3-7-5-4-8-9-8-15V51c0-17-11-30-28-30z" fill="${color}"/>
  <circle cx="60" cy="97" r="9" fill="${color}"/>
  ${mark ? `<rect x="55" y="38" width="10" height="27" rx="5" fill="${mark}"/><circle cx="60" cy="74" r="5.5" fill="${mark}"/>` : ""}
`;

const bg = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF5A6B"/><stop offset="1" stop-color="#C8102E"/>
    </linearGradient>
    <radialGradient id="shine" cx="0.3" cy="0.2" r="0.8">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>`;

// Icône arrondie (scale = taille de la cloche dans le carré)
const icon = ({ radius = 112, scale = 0.62 } = {}) => {
  const s = (512 * scale) / 120;
  const off = (512 - 120 * s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${bg}
    <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
    <rect width="512" height="512" rx="${radius}" fill="url(#shine)"/>
    <g transform="translate(${off} ${off + 6}) scale(${s})">${bell()}</g></svg>`;
};

const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 120 120">${bell("#FFFFFF", "")}</svg>`;

mkdirSync("public/icons", { recursive: true });
mkdirSync("build", { recursive: true });
mkdirSync("electron/assets", { recursive: true });

const png = (svg, size, out) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(out);

await png(icon(), 192, "public/icons/icon-192.png");
await png(icon(), 512, "public/icons/icon-512.png");
await png(icon({ radius: 0, scale: 0.5 }), 512, "public/icons/maskable-512.png");
await png(icon({ radius: 0, scale: 0.58 }), 180, "public/icons/apple-touch-icon.png");
await png(badge, 96, "public/icons/badge-96.png");
await png(icon(), 512, "build/icon.png");
await png(icon({ radius: 120, scale: 0.7 }), 64, "electron/assets/tray.png");
await png(icon(), 256, "electron/assets/icon.png");
writeFileSync("public/favicon.svg", icon().replace('width="512" height="512" ', ""));

console.log("Icônes générées.");
