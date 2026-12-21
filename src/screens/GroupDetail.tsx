import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { Avatar, Confirm, copyText, hashTone, Sheet, Spinner } from "../components/ui";
import * as api from "../lib/api";
import { displayName, timeAgo } from "../lib/format";
import { on } from "../lib/live";
import { navigate } from "../lib/router";
import { useApp } from "../lib/store";
import { ROLE_LABELS, type JoinRequest, type Member } from "../lib/types";

export function GroupDetail({ id }: { id: string }) {
  const { groups, groupsLoaded, userId, refreshGroups, toast } = useApp();
  const group = groups.find((g) => g.id === id);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [menuFor, setMenuFor] = useState<Member | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [confirm, setConfirm] = useState<null | "leave" | "delete" | "regen" | { remove: Member }>(null);
  const isAdmin = group?.role === "owner" || group?.role === "admin";

  const load = useCallback(async () => {
    try {
      setMembers(await api.fetchMembers(id));
      if (isAdmin) setRequests(await api.fetchPendingRequests(id));
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  }, [id, isAdmin, toast]);

  useEffect(() => {
    load();
    return on("groups", load);
  }, [load]);

  if (!group) {
    return (
      <div className="screen center">
        {groupsLoaded ? (
          <>
            <p className="muted">Ce groupe n'existe plus ou tu n'en fais plus partie.</p>
            <button className="btn ghost spring" onClick={() => navigate("/groups")}>Retour aux groupes</button>
          </>
        ) : <Spinner />}
      </div>
    );
  }

  const share = async () => {
    const text = `Rejoins le groupe « ${group.name} » sur Tocsin avec le code : ${group.invite_code}`;
    if (navigator.share) {
      try { await navigator.share({ title: "Tocsin", text }); return; } catch { /* annulé */ }
    }
    const ok = await copyText(text);
    toast(ok ? "Invitation copiée, colle-la dans un message." : "Impossible de copier.", ok ? "success" : "error");
  };

  const decide = async (r: JoinRequest, approve: boolean) => {
    try {
      await api.decideJoin(r.id, approve);
      toast(approve ? `${displayName(r.display_name)} a rejoint le groupe.` : "Demande refusée.", approve ? "success" : "info");
      await Promise.all([load(), refreshGroups()]);
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  const setRole = async (m: Member, role: "admin" | "member") => {
    setMenuFor(null);
    try {
      await api.setMemberRole(id, m.user_id, role);
      toast(role === "admin" ? `${displayName(m.display_name)} est maintenant admin.` : "Droits admin retirés.", "success");
      load();
    } catch (e) {
      toast(api.errorMessage(e), "error");
    }
  };

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn spring" onClick={() => navigate("/groups")} aria-label="Retour"><Icon name="left" /></button>
        <h2 className="grow">{group.name}</h2>
        {isAdmin && (
          <button className="icon-btn spring" aria-label="Renommer" onClick={() => { setNewName(group.name); setRenameOpen(true); }}>
            <Icon name="pencil" size={20} />
          </button>
        )}
      </div>

      <div className="card invite-card">
        <span className="muted small">Code d'invitation</span>
        <div className="invite-code">{group.invite_code.replace(/(.{4})/, "$1 ")}</div>
        <div className="row gap">
          <button className="btn ghost spring grow" onClick={async () => {
            const ok = await copyText(group.invite_code);
            toast(ok ? "Code copié." : "Impossible de copier.", ok ? "success" : "error");
          }}><Icon name="copy" size={18} /> Copier</button>
          <button className="btn primary spring grow" onClick={share}><Icon name="share" size={18} /> Inviter</button>
        </div>
        {isAdmin && (
          <button className="link small" onClick={() => setConfirm("regen")}><Icon name="refresh" size={14} /> Changer le code</button>
        )}
      </div>

      {isAdmin && requests.length > 0 && (
        <div className="card">
          <h3 className="card-title">Demandes à valider <span className="badge static">{requests.length}</span></h3>
          {requests.map((r) => (
            <div key={r.id} className="person">
              <Avatar name={displayName(r.display_name)} size={38} tone={hashTone(r.user_id)} />
              <span className="grow">
                <strong>{displayName(r.display_name)}</strong>
                <span className="muted small">{timeAgo(r.created_at)}</span>
              </span>
              <button className="icon-btn spring danger-soft" aria-label="Refuser" onClick={() => decide(r, false)}><Icon name="x" /></button>
              <button className="icon-btn spring success-soft" aria-label="Accepter" onClick={() => decide(r, true)}><Icon name="check" /></button>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Membres {members && <span className="muted">· {members.length}</span>}</h3>
        {!members ? <Spinner /> : members.map((m) => {
          const canManage = isAdmin && m.role !== "owner" && m.user_id !== userId;
          return (
            <div key={m.user_id} className="person">
              <Avatar name={displayName(m.display_name)} size={38} tone={hashTone(m.user_id)} />
              <span className="grow">
                <strong>{displayName(m.display_name)}{m.user_id === userId && " (toi)"}</strong>
              </span>
              <span className={`tag ${m.role !== "member" ? "gold" : ""}`}>
                {m.role !== "member" && <Icon name="crown" size={13} />} {ROLE_LABELS[m.role]}
              </span>
              {canManage && (
                <button className="icon-btn spring" aria-label="Gérer" onClick={() => setMenuFor(m)}><Icon name="sliders" size={18} /></button>
              )}
            </div>
          );
        })}
      </div>

      <div className="danger-zone">
        {group.role !== "owner" && (
          <button className="btn ghost spring" onClick={() => setConfirm("leave")}><Icon name="logout" size={18} /> Quitter le groupe</button>
        )}
        {group.role === "owner" && (
          <button className="btn danger-outline spring" onClick={() => setConfirm("delete")}><Icon name="trash" size={18} /> Supprimer le groupe</button>
        )}
      </div>

      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)} title={displayName(menuFor?.display_name)}>
        <div className="menu">
          {menuFor?.role === "member" ? (
            <button className="menu-item spring" onClick={() => menuFor && setRole(menuFor, "admin")}>
              <Icon name="crown" /> Nommer administrateur
            </button>
          ) : (
            <button className="menu-item spring" onClick={() => menuFor && setRole(menuFor, "member")}>
              <Icon name="crown" /> Retirer les droits admin
            </button>
          )}
          <button className="menu-item danger spring" onClick={() => { const m = menuFor; setMenuFor(null); if (m) setConfirm({ remove: m }); }}>
            <Icon name="userMinus" /> Retirer du groupe
          </button>
        </div>
      </Sheet>

      <Sheet open={renameOpen} onClose={() => setRenameOpen(false)} title="Renommer le groupe">
        <input className="input" maxLength={50} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
        <button className="btn primary big spring" onClick={async () => {
          try { await api.renameGroup(id, newName); await refreshGroups(); setRenameOpen(false); }
          catch (e) { toast(api.errorMessage(e), "error"); }
        }}>Enregistrer</button>
      </Sheet>

      <Confirm open={confirm === "leave"} title="Quitter le groupe ?" danger confirmLabel="Quitter"
        text={`Tu ne recevras plus les alertes de « ${group.name} » et tu ne pourras plus l'alerter.`}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try { await api.removeMember(id, userId); await refreshGroups(); navigate("/groups"); }
          catch (e) { toast(api.errorMessage(e), "error"); }
        }} />
      <Confirm open={confirm === "delete"} title="Supprimer le groupe ?" danger confirmLabel="Supprimer"
        text={`« ${group.name} » et tout son historique d'alertes seront supprimés pour tous les membres. C'est définitif.`}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try { await api.deleteGroup(id); await refreshGroups(); navigate("/groups"); }
          catch (e) { toast(api.errorMessage(e), "error"); }
        }} />
      <Confirm open={confirm === "regen"} title="Changer le code ?" confirmLabel="Changer"
        text="L'ancien code ne marchera plus. Les membres actuels restent dans le groupe."
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try { await api.regenerateCode(id); await refreshGroups(); toast("Nouveau code créé.", "success"); }
          catch (e) { toast(api.errorMessage(e), "error"); }
        }} />
      <Confirm open={typeof confirm === "object" && confirm !== null} title="Retirer ce membre ?" danger confirmLabel="Retirer"
        text={typeof confirm === "object" && confirm ? `${displayName(confirm.remove.display_name)} ne recevra plus les alertes du groupe.` : ""}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (typeof confirm !== "object" || !confirm) return;
          try { await api.removeMember(id, confirm.remove.user_id); load(); refreshGroups(); }
          catch (e) { toast(api.errorMessage(e), "error"); }
        }} />
    </div>
  );
}
