import { TRIGGER_LABELS, type TriggerMode } from "../lib/types";

const MODES: TriggerMode[] = ["long_press", "single_tap", "double_tap", "slide"];

function Illustration({ mode }: { mode: TriggerMode }) {
  return (
    <span className={`mode-illu ${mode}`} aria-hidden="true">
      <span className="mi-btn" />
      <span className="mi-finger" />
      {mode === "slide" && <span className="mi-track" />}
    </span>
  );
}

export function TriggerModePicker({ value, onChange }: { value: TriggerMode | null; onChange: (m: TriggerMode) => void }) {
  return (
    <div className="modes" role="radiogroup" aria-label="Geste de déclenchement">
      {MODES.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={value === m}
          className={`mode spring ${value === m ? "selected" : ""}`} onClick={() => onChange(m)}>
          <Illustration mode={m} />
          <span className="mode-title">{TRIGGER_LABELS[m].title}</span>
          <span className="mode-hint">{TRIGGER_LABELS[m].hint}</span>
        </button>
      ))}
    </div>
  );
}
