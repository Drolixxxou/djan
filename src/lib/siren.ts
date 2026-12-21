// Sirène générée par le navigateur (pas de fichier audio à charger).
// Les navigateurs bloquent le son tant que la personne n'a pas touché
// l'écran une fois : on « déverrouille » l'audio au premier appui.
let ctx: AudioContext | null = null;
let stopFn: (() => void) | null = null;

function context() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

export function unlockAudio() {
  const c = context();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

export function isSirenPlaying() {
  return stopFn !== null;
}

export function startSiren() {
  const c = context();
  if (!c || stopFn) return;
  c.resume().catch(() => {});
  const gain = c.createGain();
  gain.gain.value = 0.9;
  gain.connect(c.destination);

  const osc = c.createOscillator();
  osc.type = "sawtooth";
  const osc2 = c.createOscillator();
  osc2.type = "square";
  const g2 = c.createGain();
  g2.gain.value = 0.25;
  osc.connect(gain);
  osc2.connect(g2).connect(gain);

  // Balayage montant/descendant façon sirène
  const sweep = () => {
    const t = c.currentTime;
    for (let i = 0; i < 30; i++) {
      const s = t + i * 1.2;
      osc.frequency.setValueAtTime(650, s);
      osc.frequency.linearRampToValueAtTime(1450, s + 0.6);
      osc.frequency.linearRampToValueAtTime(650, s + 1.2);
      osc2.frequency.setValueAtTime(325, s);
      osc2.frequency.linearRampToValueAtTime(725, s + 0.6);
      osc2.frequency.linearRampToValueAtTime(325, s + 1.2);
    }
  };
  sweep();
  const timer = window.setInterval(sweep, 30 * 1200 - 200);
  osc.start();
  osc2.start();
  if ("vibrate" in navigator) navigator.vibrate?.([600, 200, 600, 200, 600]);

  stopFn = () => {
    window.clearInterval(timer);
    try { osc.stop(); osc2.stop(); } catch { /* déjà arrêté */ }
    gain.disconnect();
    stopFn = null;
  };
}

export function stopSiren() {
  stopFn?.();
  if ("vibrate" in navigator) navigator.vibrate?.(0);
}

/** Petit « bip » de confirmation */
export function beep(freq = 880, ms = 120) {
  const c = context();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.3, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + ms / 1000);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + ms / 1000);
}
