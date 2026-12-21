import { useEffect, useRef, useState, type ReactNode } from "react";
import { initials } from "../lib/format";
import { useApp } from "../lib/store";
import { Icon, type IconName } from "./Icon";

export function Avatar({ name, size = 40, tone = 0 }: { name: string; size?: number; tone?: number }) {
  const hues = [350, 215, 160, 35, 270, 190];
  const h = hues[Math.abs(tone) % hues.length];
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, background: `hsl(${h} 70% 55% / .18)`, color: `hsl(${h} 90% 75%)` }}>
      {initials(name)}
    </span>
  );
}

export function hashTone(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return h;
}

/** Fenêtre qui monte du bas de l'écran (centrée sur PC). */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="icon-btn spring" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Boîte de confirmation intégrée (les alert()/confirm() natifs sont bloqués dans certaines apps). */
export function Confirm({ open, title, text, confirmLabel, danger, onConfirm, onClose }: {
  open: boolean; title: string; text: string; confirmLabel: string; danger?: boolean;
  onConfirm: () => void | Promise<void>; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="muted" style={{ marginBottom: 18 }}>{text}</p>
      <div className="row gap">
        <button className="btn ghost spring grow" onClick={onClose}>Annuler</button>
        <button className={`btn spring grow ${danger ? "danger" : "primary"}`} disabled={busy}
          onClick={async () => { setBusy(true); try { await onConfirm(); onClose(); } finally { setBusy(false); } }}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <Icon name={t.kind === "error" ? "warning" : t.kind === "success" ? "check" : "info"} size={18} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Bouton qu'il faut maintenir appuyé (pour les actions sensibles). */
export function HoldButton({ ms = 2000, onDone, children, className = "" }: { ms?: number; onDone: () => void; children: ReactNode; className?: string }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const stop = () => { setHolding(false); if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      className={`btn hold spring ${holding ? "holding" : ""} ${className}`}
      style={{ ["--hold" as string]: `${ms}ms` }}
      onPointerDown={() => { setHolding(true); timer.current = window.setTimeout(() => { stop(); navigator.vibrate?.(60); onDone(); }, ms); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="hold-fill" />
      <span className="hold-label">{children}</span>
    </button>
  );
}

export function EmergencyNumbers() {
  const nums = [
    { n: "17", l: "Police" },
    { n: "18", l: "Pompiers" },
    { n: "15", l: "SAMU" },
    { n: "112", l: "Urgence UE" },
  ];
  return (
    <div className="sos-grid">
      {nums.map((x) => (
        <a key={x.n} className="sos spring" href={`tel:${x.n}`}>
          <strong>{x.n}</strong>
          <span>{x.l}</span>
        </a>
      ))}
    </div>
  );
}

export function Tile({ icon, title, value, sub, onClick, accent, badge }: {
  icon: IconName; title: string; value?: ReactNode; sub?: ReactNode; onClick?: () => void; accent?: string; badge?: number;
}) {
  return (
    <button className="tile spring" onClick={onClick} style={accent ? { ["--accent" as string]: accent } : undefined}>
      <span className="tile-icon"><Icon name={icon} size={20} /></span>
      {!!badge && <span className="badge">{badge}</span>}
      <span className="tile-title">{title}</span>
      {value !== undefined && <span className="tile-value">{value}</span>}
      {sub && <span className="tile-sub">{sub}</span>}
    </button>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      {children}
    </div>
  );
}

export function Spinner() {
  return <span className="spinner" aria-label="Chargement" />;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
