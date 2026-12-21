// Le symbole d'alerte de Tocsin : une cloche (le tocsin) qui sonne,
// avec ondes de choc et point d'exclamation. Dessin vectoriel 2D.
export function AlertSymbol({ size = 96, ringing = true }: { size?: number; ringing?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className={ringing ? "bell ringing" : "bell"}>
      <defs>
        <linearGradient id="bellBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFE1E5" />
        </linearGradient>
        <linearGradient id="bellShade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="1" stopColor="#B3122B" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      {/* Ondes */}
      <g fill="none" stroke="#FFFFFF" strokeLinecap="round" className="waves">
        <path d="M22 34c-6 8-8 17-7 27" strokeWidth="6" opacity="0.95" />
        <path d="M10 26C2 37-1 50 1 64" strokeWidth="5" opacity="0.55" />
        <path d="M98 34c6 8 8 17 7 27" strokeWidth="6" opacity="0.95" />
        <path d="M110 26c8 11 11 24 9 38" strokeWidth="5" opacity="0.55" />
      </g>
      <g className="bell-body">
        {/* Anneau */}
        <circle cx="60" cy="16" r="7" fill="none" stroke="#FFFFFF" strokeWidth="5" />
        {/* Corps de la cloche */}
        <path
          d="M60 21c-17 0-28 13-28 30v15c0 6-3 11-8 15-3 2-1 7 3 7h66c4 0 6-5 3-7-5-4-8-9-8-15V51c0-17-11-30-28-30z"
          fill="url(#bellBody)"
        />
        <path
          d="M60 21c-17 0-28 13-28 30v15c0 6-3 11-8 15-3 2-1 7 3 7h66c4 0 6-5 3-7-5-4-8-9-8-15V51c0-17-11-30-28-30z"
          fill="url(#bellShade)"
        />
        {/* Battant */}
        <circle cx="60" cy="97" r="9" fill="#FFFFFF" />
        {/* Point d'exclamation */}
        <rect x="55" y="38" width="10" height="27" rx="5" fill="#E11D3A" />
        <circle cx="60" cy="74" r="5.5" fill="#E11D3A" />
      </g>
    </svg>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }}>
      <AlertSymbol size={size * 0.78} ringing={false} />
    </span>
  );
}
