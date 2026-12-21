import type { ReactElement } from "react";

// Jeu d'icônes en trait (style « lucide »), dessinées en SVG.
const P: Record<string, string[]> = {
  home: ["M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  users: ["M16 21v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1", "M16 3.13a4 4 0 0 1 0 7.75", "M22 21v-1a5 5 0 0 0-3.5-4.77"],
  clock: ["M12 6v6l4 2"],
  sliders: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
  plus: ["M12 5v14", "M5 12h14"],
  login: ["M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4", "m10 17 5-5-5-5", "M15 12H3"],
  copy: ["M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"],
  share: ["M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", "m16 6-4-4-4 4", "M12 2v13"],
  phone: ["M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"],
  pin: ["M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"],
  navigation: ["M3 11 22 2l-9 19-2-8-8-2z"],
  check: ["M20 6 9 17l-5-5"],
  x: ["M18 6 6 18", "M6 6l12 12"],
  right: ["m9 18 6-6-6-6"],
  left: ["m15 18-6-6 6-6"],
  bell: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  shield: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
  refresh: ["M21 12a9 9 0 1 1-3-6.7L21 8", "M21 3v5h-5"],
  trash: ["M3 6h18", "M8 6V4h8v2", "M19 6l-1 14H6L5 6"],
  crown: ["M2 19h20", "M3 7l5 5 4-7 4 7 5-5-2 10H5z"],
  userMinus: ["M16 21v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1", "M17 11h6"],
  battery: ["M22 11v2"],
  globe: ["M2 12h20", "M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"],
  pencil: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
  monitor: ["M8 21h8", "M12 17v4"],
  phoneDevice: ["M12 18h.01"],
  volumeOff: ["M11 5 6 9H2v6h4l5 4z", "m22 9-6 6", "m16 9 6 6"],
  info: ["M12 16v-4", "M12 8h.01"],
  warning: ["M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", "M12 9v4", "M12 17h.01"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"],
  mail: ["m22 7-10 6L2 7"],
  lock: ["M7 11V7a5 5 0 0 1 10 0v4"],
  hand: ["M18 11V6a2 2 0 0 0-4 0v5", "M14 10V4a2 2 0 0 0-4 0v6", "M10 10.5V6a2 2 0 0 0-4 0v8", "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"],
  github: ["M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4", "M9 18c-4.51 2-5-2-7-2"],
};

const EXTRA: Record<string, ReactElement> = {
  users: <circle cx="9" cy="7" r="4" />,
  clock: <circle cx="12" cy="12" r="10" />,
  copy: <rect x="9" y="9" width="13" height="13" rx="2" />,
  pin: <circle cx="12" cy="10" r="3" />,
  userMinus: <circle cx="9" cy="7" r="4" />,
  battery: <rect x="2" y="7" width="16" height="10" rx="2" />,
  globe: <circle cx="12" cy="12" r="10" />,
  monitor: <rect x="2" y="3" width="20" height="14" rx="2" />,
  phoneDevice: <rect x="5" y="2" width="14" height="20" rx="2" />,
  info: <circle cx="12" cy="12" r="10" />,
  eye: <circle cx="12" cy="12" r="3" />,
  mail: <rect x="2" y="4" width="20" height="16" rx="2" />,
  lock: <rect x="3" y="11" width="18" height="11" rx="2" />,
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 22, stroke = 2, className }: { name: IconName; size?: number; stroke?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {EXTRA[name]}
      {P[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
