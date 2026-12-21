import { useState } from "react";
import { displayName } from "../lib/format";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import { Logo } from "./AlertSymbol";
import { Avatar, hashTone, Sheet } from "./ui";
import { Icon } from "./Icon";

/** En-tête : logo à gauche ; à droite le bloc « Léa » et, juste dessous,
 *  le bouton MONDE de la même taille (canal Monde = V2, bientôt). */
export function Header({ title }: { title?: string }) {
  const { profile, userId } = useApp();
  const [mondeOpen, setMondeOpen] = useState(false);
  const name = displayName(profile?.display_name);
  return (
    <header className="header">
      <div className="header-left">
        <Logo size={44} />
        <div>
          <div className="brand">Tocsin</div>
          {title && <div className="header-title">{title}</div>}
        </div>
      </div>
      <div className="header-right">
        <button className="user-pill spring" onClick={() => navigate("/settings")}>
          <Avatar name={name} size={30} tone={hashTone(userId)} />
          <span>{name}</span>
        </button>
        <button className="monde-btn spring" onClick={() => setMondeOpen(true)} aria-label="Canal Monde (bientôt)">
          MONDE
          <span className="soon">bientôt</span>
        </button>
      </div>
      <Sheet open={mondeOpen} onClose={() => setMondeOpen(false)} title="Canal Monde">
        <div className="monde-info">
          <span className="monde-globe"><Icon name="globe" size={34} /></span>
          <p>
            Le canal <strong>Monde</strong> arrive dans la prochaine version. Il permettra d'alerter aussi les
            personnes de Tocsin autour de toi, en plus de tes groupes.
          </p>
          <p className="muted">
            Pour l'instant, tes alertes vont uniquement aux groupes que tu choisis (ta famille, tes proches).
          </p>
        </div>
      </Sheet>
    </header>
  );
}
