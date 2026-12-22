import { useState } from "react";
import { APP_NAME } from "../config";
import { displayName } from "../lib/format";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import { Logo } from "./AlertSymbol";
import { Avatar, Sheet } from "./ui";
import { Icon } from "./Icon";

/** En-tête : logo à gauche ; à droite le bloc « Léa » et, juste dessous,
 *  le bouton MONDE de la même taille (canal Monde = V2, bientôt). */
export function Header({ title }: { title?: string }) {
  const { profile } = useApp();
  const [mondeOpen, setMondeOpen] = useState(false);
  const name = displayName(profile?.display_name);
  return (
    <header className="header">
      <div className="header-left">
        <Logo size={44} />
        <div>
          <div className="brand">{APP_NAME}</div>
          {title && <div className="header-title">{title}</div>}
        </div>
      </div>
      <div className="header-right">
        <button className="user-pill spring" onClick={() => navigate("/settings")}>
          <Avatar name={name} size={30} />
          <span>{name}</span>
        </button>
        <button className="monde-btn spring" onClick={() => setMondeOpen(true)} aria-label="Canal Monde (bientôt)">
          Monde <span className="soon">bientôt</span>
        </button>
      </div>
      <Sheet open={mondeOpen} onClose={() => setMondeOpen(false)} title="Canal Monde">
        <div className="monde-info">
          <span className="monde-globe"><Icon name="globe" size={34} /></span>
          <p>
            Le canal <strong>Monde</strong> est un projet : alerter aussi les personnes de {APP_NAME} autour de toi.
            Il est <strong>désactivé</strong> et n'ouvrira qu'avec des protections adaptées et ton accord explicite.
          </p>
          <p className="muted">
            Tes alertes vont uniquement aux groupes que tu choisis (ta famille, tes proches).
          </p>
        </div>
      </Sheet>
    </header>
  );
}
