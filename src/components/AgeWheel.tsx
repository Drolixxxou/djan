import { useEffect, useRef, type KeyboardEvent } from "react";

const ROW = 48; // hauteur d'une ligne, comme dans .age-wheel (styles.css)

/** Rouleau qui défile, comme pour régler un réveil. Il commence vide : aucun âge n'est suggéré. */
export function AgeWheel({ value, onChange, min = 1, max = 99, label }: {
  value: number | null; onChange: (age: number | null) => void; min?: number; max?: number; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const ages = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const index = value === null ? 0 : value - min + 1;

  // Remet le rouleau en face de la valeur (retour en arrière, formulaire vidé).
  useEffect(() => {
    const el = box.current;
    if (el && Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW;
  }, [index]);

  const goTo = (i: number) => box.current?.scrollTo({ top: Math.max(0, Math.min(ages.length, i)) * ROW, behavior: "smooth" });

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (!step) return;
    e.preventDefault();
    goTo(index + step);
  };

  return (
    <div className="age-wheel">
      <div ref={box} className="age-wheel-scroll" tabIndex={0} role="spinbutton" aria-label={label}
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? "Aucun âge choisi" : `${value} ${value > 1 ? "ans" : "an"}`} onKeyDown={onKey}
        onScroll={(e) => {
          const i = Math.min(ages.length, Math.round(e.currentTarget.scrollTop / ROW));
          if (i !== index) onChange(i === 0 ? null : ages[i - 1]);
        }}>
        <div className={index === 0 ? "on" : ""} onClick={() => goTo(0)}>Fais défiler</div>
        {ages.map((a, i) => (
          <div key={a} className={i + 1 === index ? "on" : ""} onClick={() => goTo(i + 1)}>{a} {a > 1 ? "ans" : "an"}</div>
        ))}
      </div>
    </div>
  );
}
