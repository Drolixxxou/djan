import { useEffect, useRef, useState, type ReactNode } from "react";
import { emergency } from "../lib/emergency";
import { initials } from "../lib/format";
import { useApp } from "../lib/store";
import { Icon, type IconName } from "./Icon";

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {initials(name)}
    </span>
  );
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
  const { code, name, nums } = emergency();
  return (
    <div>
      <div className="sos-grid">
        {nums.map((x) => (
          <a key={x.n} className="sos spring" href={`tel:${x.n}`}>
            <strong>{x.n}</strong>
            <span>{x.l}</span>
          </a>
        ))}
      </div>
      <p className="muted small center-text sos-note">
        {code === "EU" ? "Vérifie aussi le numéro d'urgence local." : `Numéros pour : ${name}.`}
      </p>
    </div>
  );
}

/** Rappel court, à afficher partout où on pourrait compter sur l'appli seule. */
export function EmergencyReminder({ className = "" }: { className?: string }) {
  const { nums } = emergency();
  const main = nums.length > 1 ? [nums[0], nums.find((x) => x.n === "112") ?? nums[1]] : nums;
  const shown = main[0].n === main[1]?.n ? [main[0], nums[1]] : main;
  return (
    <p className={className}>
      Ne remplace pas les secours. En danger immédiat, appelle le{" "}
      {shown.map((x, i) => <span key={x.n}>{i > 0 && " ou le "}<a href={`tel:${x.n}`}>{x.n}</a></span>)}.
    </p>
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
