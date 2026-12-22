// Génère toutes les icônes (PWA, iPhone, app PC, barre des tâches) à partir
// du logo : un quartier vu d'en haut et un point de localisation.
// Lancer : npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const ORANGE = "#ff6a00";
const BORD = "#00190c";

const rue = (x1, y1, x2, y2, l) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#fff" stroke-width="${l}"/>`;
const rues = `<g transform="rotate(-24 256 380)">${[[76, 24], [256, 42], [436, 24]].map(([x, l]) => rue(x, -300, x, 800, l)).join("")}${
  [[40, 24], [210, 24], [380, 42], [550, 24]].map(([y, l]) => rue(-300, y, 800, y, l)).join("")}</g>`;

const point = (x, y, taille) => `<g transform="translate(${x} ${y}) scale(${taille})">
  <path d="M0 0C-14 -30 -46 -56 -46 -92A46 46 0 0 1 46 -92C46 -56 14 -30 0 0z" fill="${ORANGE}" stroke="#000" stroke-width="11" stroke-linejoin="round"/>
  <circle cy="-92" r="18" fill="#000"/></g>`;

const degrade = `<defs><radialGradient id="g" cx="50%" cy="50%" r="72%">
  <stop offset="0" stop-color="#00843f"/><stop offset=".5" stop-color="#004a24"/><stop offset="1" stop-color="#000a05"/></radialGradient></defs>`;

// Le bord sombre arrête les rues avant le bord : l'icône reste d'un seul bloc sur fond blanc.
const bord = `<path fill="${BORD}" fill-rule="evenodd" d="M0 0H512V512H0zM119 30A89 89 0 0 0 30 119V393A89 89 0 0 0 119 482H393A89 89 0 0 0 482 393V119A89 89 0 0 0 393 30z"/>`;

const svg = (dessin, rayon) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${degrade}
  <clipPath id="c"><rect width="512" height="512" rx="${rayon}"/></clipPath>
  <g clip-path="url(#c)"><rect width="512" height="512" fill="url(#g)"/>${dessin}</g></svg>`;

const icone = (rayon) => svg(rues + bord + point(256, 380, 2.1), rayon);
// Android découpe l'icône en rond : tout l'important tient dans le centre.
const decoupable = svg(rues + point(256, 380, 1.75), 0);
// Près de l'horloge (16 px) : presque que le point, sinon c'est illisible.
const horloge = svg(point(256, 478, 3.05), 118);
// Notifications Android : une seule couleur, le blanc.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <path fill="#fff" fill-rule="evenodd" d="M48 90C40 72 20 58 20 36A28 28 0 0 1 76 36C76 58 56 72 48 90zM48 25A11 11 0 1 0 48 47A11 11 0 1 0 48 25z"/></svg>`;

mkdirSync("public/icons", { recursive: true });
mkdirSync("build", { recursive: true });
mkdirSync("electron/assets", { recursive: true });

const png = (dessin, taille, sortie) => sharp(Buffer.from(dessin), { density: 144 }).resize(taille, taille).png().toFile(sortie);

await png(icone(118), 192, "public/icons/icon-192.png");
await png(icone(118), 512, "public/icons/icon-512.png");
await png(decoupable, 512, "public/icons/maskable-512.png");
await png(icone(0), 180, "public/icons/apple-touch-icon.png");
await png(badge, 96, "public/icons/badge-96.png");
await png(icone(118), 512, "build/icon.png");
await png(horloge, 64, "electron/assets/tray.png");
await png(icone(118), 256, "electron/assets/icon.png");
writeFileSync("public/favicon.svg", icone(118).replace('width="512" height="512">', ">"));

console.log("Icônes générées.");
