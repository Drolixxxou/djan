import { useEffect, useState } from "react";
import * as api from "../lib/api";
import { displayName } from "../lib/format";
import { on } from "../lib/live";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import type { Group, Member } from "../lib/types";
import { Avatar } from "./ui";

const SHOWN = 6;

/** Les personnes qui recevront l'alerte. */
export function GroupPanel({ group }: { group: Group }) {
  const { userId } = useApp();
  const [members, setMembers] = useState<Member[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.fetchMembers(group.id).then((m) => { if (alive) setMembers(m); }).catch(() => {});
    setMembers(null);
    load();
    const off = on("groups", load);
    return () => { alive = false; off(); };
  }, [group.id]);

  const others = members?.filter((m) => m.user_id !== userId) ?? [];
  return (
    <section className="card group-panel">
      <h3>{group.name}</h3>
      {members && others.length === 0 && <p>Tu es seul dans ce groupe : personne ne recevra ton alerte.</p>}
      {others.slice(0, SHOWN).map((m) => (
        <div key={m.user_id} className="row gap">
          <Avatar name={displayName(m.display_name)} size={38} />
          <span>{displayName(m.display_name)}</span>
        </div>
      ))}
      {others.length > SHOWN && <p>et {others.length - SHOWN} de plus</p>}
      <button className="link" onClick={() => navigate(`/groups/${group.id}`)}>
        {members && others.length === 0 ? "Inviter mes proches" : "Voir le groupe"}
      </button>
    </section>
  );
}
