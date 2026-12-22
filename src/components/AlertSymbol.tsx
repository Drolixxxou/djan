/** La cloche d'alerte : une seule couleur, celle du texte autour. */
export function AlertSymbol({ size = 96, ringing = true }: { size?: number; ringing?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className={ringing ? "bell ringing" : "bell"}>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="7" className="waves">
        <path d="M20 32c-6 8-8 18-7 29" />
        <path d="M100 32c6 8 8 18 7 29" />
      </g>
      <g className="bell-body" fill="currentColor">
        <circle cx="60" cy="16" r="7" fill="none" stroke="currentColor" strokeWidth="5" />
        <path d="M60 21c-17 0-28 13-28 30v15c0 6-3 11-8 15-3 2-1 7 3 7h66c4 0 6-5 3-7-5-4-8-9-8-15V51c0-17-11-30-28-30z" />
        <circle cx="60" cy="98" r="9" />
      </g>
    </svg>
  );
}

/** Le logo : un quartier vu d'en haut et un point de localisation (dessin dans scripts/gen-icons.mjs). */
export function Logo({ size = 36 }: { size?: number }) {
  return <img className="logo" src="./favicon.svg" alt="" width={size} height={size} draggable={false} />;
}
