import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { TriggerMode } from "../lib/types";
import { AlertSymbol } from "./AlertSymbol";

const LONG_PRESS_MS = 1000;
const DOUBLE_TAP_MS = 2000;

interface Props {
  mode: TriggerMode;
  onTrigger: () => void;
  disabled?: boolean;
  label?: string;
  sublabel?: string;
  compact?: boolean;
}

/** Le gros bouton d'alerte, qui obéit au geste choisi dans les réglages. */
export function TriggerButton({ mode, onTrigger, disabled, label = "ALERTE", sublabel, compact }: Props) {
  if (mode === "slide") {
    return <SlideTrigger onTrigger={onTrigger} disabled={disabled} label={label} sublabel={sublabel} compact={compact} />;
  }
  return <PressTrigger mode={mode} onTrigger={onTrigger} disabled={disabled} label={label} sublabel={sublabel} compact={compact} />;
}

function PressTrigger({ mode, onTrigger, disabled, label, sublabel, compact }: Props) {
  const [pressing, setPressing] = useState(false);
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);
  const armTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
    if (armTimer.current) window.clearTimeout(armTimer.current);
  }, []);

  const fire = () => {
    setPressing(false);
    setArmed(false);
    navigator.vibrate?.(80);
    onTrigger();
  };

  const down = (e: RPointerEvent) => {
    if (disabled) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setPressing(true);
    if (mode === "long_press") {
      timer.current = window.setTimeout(fire, LONG_PRESS_MS);
    }
  };

  const up = () => {
    if (disabled) return;
    const wasPressing = pressing;
    setPressing(false);
    if (mode === "long_press") {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = null;
      return;
    }
    if (!wasPressing) return;
    if (mode === "single_tap") return fire();
    if (mode === "double_tap") {
      if (armed) {
        if (armTimer.current) window.clearTimeout(armTimer.current);
        return fire();
      }
      setArmed(true);
      navigator.vibrate?.(30);
      armTimer.current = window.setTimeout(() => setArmed(false), DOUBLE_TAP_MS);
    }
  };

  const cancel = () => {
    setPressing(false);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <button
      type="button"
      className={`trigger ${compact ? "compact" : ""} ${pressing ? "pressing" : ""} ${armed ? "armed" : ""} ${mode === "long_press" ? "long" : ""}`}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={cancel}
      onPointerLeave={mode === "long_press" ? cancel : undefined}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!disabled) fire(); } }}
      aria-label={`${label} — ${sublabel ?? ""}`}
    >
      <span className="trigger-halo" />
      <span className="trigger-halo two" />
      {mode === "long_press" && (
        <svg className="trigger-progress" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" pathLength="100" />
        </svg>
      )}
      <span className="trigger-face">
        <AlertSymbol size={compact ? 64 : 92} ringing={false} />
        <span className="trigger-label">{armed ? "ENCORE !" : label}</span>
        {sublabel && <span className="trigger-sub">{sublabel}</span>}
      </span>
    </button>
  );
}

function SlideTrigger({ onTrigger, disabled, label, sublabel, compact }: Omit<Props, "mode">) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef({ px: 0, x: 0, max: 0 });

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (disabled || !track.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const thumb = e.currentTarget.getBoundingClientRect().width;
    start.current = { px: e.clientX, x, max: track.current.clientWidth - thumb - 12 };
    setDragging(true);
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const nx = Math.min(start.current.max, Math.max(0, start.current.x + e.clientX - start.current.px));
    setX(nx);
  };
  const up = () => {
    if (!dragging) return;
    setDragging(false);
    if (x >= start.current.max * 0.88) {
      setX(start.current.max);
      navigator.vibrate?.(80);
      onTrigger();
      window.setTimeout(() => setX(0), 600);
    } else {
      setX(0);
    }
  };
  const pct = start.current.max ? x / start.current.max : 0;

  return (
    <div className={`slide-track ${compact ? "compact" : ""} ${disabled ? "disabled" : ""}`} ref={track}
      aria-label={`${label} — ${sublabel ?? ""}`}>
      <div className="slide-fill" style={{ width: `calc(${x}px + var(--thumb))` }} />
      <span className="slide-text" style={{ opacity: 1 - pct * 1.4 }}>
        <strong>{label}</strong>
        <span>{sublabel ?? "Glisse jusqu'au bout"}</span>
        <span className="slide-chevrons">›››</span>
      </span>
      <div
        className={`slide-thumb ${dragging ? "dragging" : ""}`}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => { if (e.key === "Enter" && !disabled) onTrigger(); }}
      >
        <AlertSymbol size={compact ? 38 : 48} ringing={false} />
      </div>
    </div>
  );
}
