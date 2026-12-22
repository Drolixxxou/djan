import { navigate, type Route } from "../lib/router";
import { APP_NAME } from "../config";
import { useApp } from "../lib/store";
import { Logo } from "./AlertSymbol";
import { Icon, type IconName } from "./Icon";

const TABS: { key: Route["name"]; path: string; label: string; icon: IconName }[] = [
  { key: "home", path: "/", label: "Accueil", icon: "home" },
  { key: "groups", path: "/groups", label: "Groupes", icon: "users" },
  { key: "history", path: "/history", label: "Historique", icon: "clock" },
  { key: "settings", path: "/settings", label: "Réglages", icon: "sliders" },
];

export function BottomNav({ route }: { route: Route }) {
  const { pendingCounts } = useApp();
  const pending = Object.values(pendingCounts).reduce((a, b) => a + b, 0);
  const current = route.name === "group" ? "groups" : route.name;
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      <div className="tabbar-brand"><Logo size={40} /><span>{APP_NAME}</span></div>
      {TABS.map((t) => (
        <button key={t.key} className={`tab spring ${current === t.key ? "active" : ""}`}
          onClick={() => navigate(t.path)} aria-current={current === t.key ? "page" : undefined}>
          <span className="tab-icon">
            <Icon name={t.icon} size={23} />
            {t.key === "groups" && pending > 0 && <span className="dot-badge">{pending}</span>}
          </span>
          <span className="tab-label">{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
