import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Empty, Sheet } from "../components/ui";
import * as api from "../lib/api";
import { on } from "../lib/live";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import { ROLE_LABELS, type JoinRequest } from "../lib/types";

export function GroupsScreen() {
  const { groups, groupsLoaded, pendingCounts, userId, refreshGroups, setSelectedGroupId, toast } = useApp();
  const query = window.location.hash.split("?")[1] ?? "";
  const [createOpen, setCreateOpen] = useState(query.includes("new=1"));
  const [joinOpen, setJoinOpen] = useState(query.includes("join=1"));
  const [name, setName] = useState("Famille");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<(JoinRequest & { group_name?: string })[]>([]);

  const loadMine = () => api.fetchMyRequests(userId).then(setMine).catch(() => {});
  useEffect(() => {
    loadMine();
    return on("groups", loadMine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const g = await api.createGroup(name.trim()) as { id: string };
      await refreshGroups();
      setSelectedGroupId(g.id);
      setCreateOpen(false);
      toast("Groupe créé ! Partage le code d'invitation à tes proches.", "success");
      navigate(`/groups/${g.id}`);
    } catch (e) {
      toast(api.errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 6) return toast("Le code fait 8 caractères.", "error");
    setBusy(true);
    try {
      const r = await api.requestJoin(code);
      setJoinOpen(false);
      setCode("");
      toast(`Demande envoyée à l'admin de « ${r.group_name} ». Tu recevras une notification dès qu'elle est validée.`, "success");
      loadMine();
    } catch (e) {
      toast(api.errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <Header title="Groupes" />

      <div className="row gap action-row">
        <button className="btn primary spring grow" onClick={() => setCreateOpen(true)}>
          <Icon name="plus" size={18} /> Créer un groupe
        </button>
        <button className="btn ghost spring grow" onClick={() => setJoinOpen(true)}>
          <Icon name="login" size={18} /> Rejoindre
        </button>
      </div>

      {mine.length > 0 && (
        <div className="card pending-card">
          <Icon name="clock" />
          <span>
            {mine.length === 1 ? "1 demande en attente" : `${mine.length} demandes en attente`} de validation par un admin.
          </span>
        </div>
      )}

      {groupsLoaded && groups.length === 0 ? (
        <Empty icon="users" title="Aucun groupe pour l'instant"
          text="Crée le groupe de ta famille, ou rejoins celui d'un proche avec son code d'invitation." />
      ) : (
        <div className="list">
          {groups.map((g) => (
            <button key={g.id} className="group-card spring" onClick={() => navigate(`/groups/${g.id}`)}>
              <span className="group-icon"><Icon name="users" /></span>
              <span className="grow">
                <strong>{g.name}</strong>
                <span className="muted small">{g.member_count} membre{g.member_count > 1 ? "s" : ""} · {ROLE_LABELS[g.role]}</span>
              </span>
              {!!pendingCounts[g.id] && <span className="badge static">{pendingCounts[g.id]}</span>}
              <Icon name="right" />
            </button>
          ))}
        </div>
      )}

      <Sheet open={createOpen} onClose={() => setCreateOpen(false)} title="Nouveau groupe">
        <label className="label" htmlFor="gname">Nom du groupe</label>
        <input id="gname" className="input" maxLength={50} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Famille, Potes de Saint-Gilles…" autoFocus onKeyDown={(e) => e.key === "Enter" && create()} />
        <p className="hint">Tu en seras l'administrateur. Tu pourras nommer d'autres admins.</p>
        <button className="btn primary big spring" disabled={busy} onClick={create}>Créer le groupe</button>
      </Sheet>

      <Sheet open={joinOpen} onClose={() => setJoinOpen(false)} title="Rejoindre un groupe">
        <label className="label" htmlFor="gcode">Code d'invitation</label>
        <input id="gcode" className="input code" maxLength={12} value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EX : K7PQ2MZA" autoFocus
          autoCapitalize="characters" onKeyDown={(e) => e.key === "Enter" && join()} />
        <p className="hint">Un admin du groupe devra valider ta demande.</p>
        <button className="btn primary big spring" disabled={busy} onClick={join}>Envoyer la demande</button>
      </Sheet>
    </div>
  );
}
