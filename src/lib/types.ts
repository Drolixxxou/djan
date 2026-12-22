export type TriggerMode = "long_press" | "single_tap" | "double_tap" | "slide";
export type Role = "owner" | "admin" | "member";
export type AlertStatus = "active" | "cancelled" | "ended";

export interface Profile {
  id: string;
  display_name: string;
  trigger_mode: TriggerMode | null;
  world_enabled: boolean;
}

/** « ok » : aucun accord à attendre. « blocked » : l'appli reste fermée en attendant le parent. */
export interface AgeStatus {
  age: number | null;
  status: "unknown" | "ok" | "none" | "pending" | "refused";
  blocked: boolean;
  parent_email: string | null;
}

export interface PendingConsent {
  id: string;
  child_name: string;
  child_email: string;
  child_age: number;
  created_at: string;
}

export interface Child {
  child_id: string;
  name: string;
  age: number;
  since: string;
  can_manage: boolean;
}

export interface Group {
  id: string;
  name: string;
  kind: "private" | "world";
  invite_code: string;
  created_at: string;
  role: Role;
  member_count: number;
}

export interface Member {
  user_id: string;
  role: Role;
  display_name: string;
}

export interface JoinRequest {
  id: string;
  group_id: string;
  user_id: string;
  status: "pending" | "approved" | "refused";
  created_at: string;
  display_name?: string;
  group_name?: string;
}

export interface Alert {
  id: string;
  sender_id: string;
  group_id: string | null;
  scope: "group" | "world";
  status: AlertStatus;
  created_at: string;
  cancel_deadline: string;
  ended_at: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  position_at: string | null;
  battery: number | null;
}

export interface AlertResponse {
  alert_id: string;
  user_id: string;
  status: "seen" | "coming";
  updated_at: string;
}

export const TRIGGER_LABELS: Record<TriggerMode, { title: string; hint: string }> = {
  long_press: { title: "Appui long", hint: "Maintiens le bouton appuyé 1 seconde" },
  single_tap: { title: "Appui simple", hint: "Un seul appui déclenche l'alerte" },
  double_tap: { title: "Double appui", hint: "Appuie 2 fois en moins de 2 secondes" },
  slide: { title: "Glisser vers la droite", hint: "Fais glisser le bouton jusqu'au bout" },
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Créateur",
  admin: "Admin",
  member: "Membre",
};
