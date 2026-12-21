-- =====================================================================
-- Alerte Famille — schéma initial (V1 : groupes privés / Famille)
-- Le canal « Monde » (V2) est prévu dans les colonnes `kind` / `scope`
-- mais n'est pas encore activé.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------
-- Configuration privée (jamais exposée par l'API)
-- Valeurs à insérer à la main, voir README : functions_url,
-- internal_secret, vapid_public, vapid_private, vapid_subject.
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.app_config (
  key   text primary key,
  value text not null
);

create function public.get_app_config(p_key text)
returns text language sql stable security definer set search_path = ''
as $$ select value from private.app_config where key = p_key $$;

revoke execute on function public.get_app_config(text) from public, anon, authenticated;
grant execute on function public.get_app_config(text) to service_role;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  trigger_mode  text check (trigger_mode in ('long_press','single_tap','double_tap','slide')),
  world_enabled boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 50),
  kind        text not null default 'private' check (kind in ('private','world')),
  invite_code text not null unique,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.memberships (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'member' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);

create table public.join_requests (
  id                   uuid primary key default gen_random_uuid(),
  group_id             uuid not null references public.groups(id) on delete cascade,
  user_id              uuid not null references auth.users(id) on delete cascade,
  status               text not null default 'pending' check (status in ('pending','approved','refused')),
  created_at           timestamptz not null default now(),
  decided_by           uuid references auth.users(id) on delete set null,
  decided_at           timestamptz
);
create unique index join_requests_one_pending
  on public.join_requests(group_id, user_id) where status = 'pending';
create index join_requests_group_idx on public.join_requests(group_id);

create table public.alerts (
  id              uuid primary key default gen_random_uuid(),
  sender_id       uuid not null references auth.users(id) on delete cascade,
  group_id        uuid references public.groups(id) on delete cascade,
  scope           text not null default 'group' check (scope in ('group','world')),
  status          text not null default 'active' check (status in ('active','cancelled','ended')),
  created_at      timestamptz not null default now(),
  cancel_deadline timestamptz not null default now() + interval '10 seconds',
  ended_at        timestamptz,
  lat             double precision,
  lng             double precision,
  accuracy        real,
  position_at     timestamptz,
  battery         smallint check (battery between 0 and 100)
);
create index alerts_group_idx  on public.alerts(group_id, created_at desc);
create index alerts_sender_idx on public.alerts(sender_id, created_at desc);

create table public.alert_responses (
  alert_id   uuid not null references public.alerts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  status     text not null check (status in ('seen','coming')),
  updated_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- ---------------------------------------------------------------------
-- Profil créé automatiquement à l'inscription
-- ---------------------------------------------------------------------
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Fonctions d'aide pour les règles d'accès (RLS)
-- ---------------------------------------------------------------------
create function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.memberships m
                     where m.group_id = gid and m.user_id = (select auth.uid())) $$;

create function public.is_group_admin(gid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.memberships m
                     where m.group_id = gid and m.user_id = (select auth.uid())
                       and m.role in ('owner','admin')) $$;

create function public.can_see_profile(uid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select uid = (select auth.uid())
      or exists (select 1 from public.memberships a
                 join public.memberships b on a.group_id = b.group_id
                 where a.user_id = (select auth.uid()) and b.user_id = uid)
      or exists (select 1 from public.join_requests r
                 join public.memberships m on m.group_id = r.group_id
                 where r.user_id = uid and r.status = 'pending'
                   and m.user_id = (select auth.uid()) and m.role in ('owner','admin'))
$$;

create function public.can_see_alert(aid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.alerts a
                 where a.id = aid
                   and (a.sender_id = (select auth.uid())
                        or (a.group_id is not null and exists (
                              select 1 from public.memberships m
                              where m.group_id = a.group_id and m.user_id = (select auth.uid())))))
$$;

create function public.generate_invite_code()
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code  text;
begin
  loop
    bytes := extensions.gen_random_bytes(8);
    code := '';
    for i in 0..7 loop
      code := code || substr(alphabet, 1 + (get_byte(bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.groups             enable row level security;
alter table public.memberships        enable row level security;
alter table public.join_requests      enable row level security;
alter table public.alerts             enable row level security;
alter table public.alert_responses    enable row level security;
alter table public.push_subscriptions enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (public.can_see_profile(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy groups_select on public.groups for select to authenticated
  using (public.is_group_member(id));
create policy groups_update on public.groups for update to authenticated
  using (public.is_group_admin(id)) with check (public.is_group_admin(id));

create policy memberships_select on public.memberships for select to authenticated
  using (public.is_group_member(group_id));
create policy memberships_delete on public.memberships for delete to authenticated
  using (role <> 'owner' and (user_id = (select auth.uid()) or public.is_group_admin(group_id)));

create policy join_requests_select on public.join_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_group_admin(group_id));

create policy alerts_select on public.alerts for select to authenticated
  using (sender_id = (select auth.uid())
         or (group_id is not null and public.is_group_member(group_id)));

create policy alert_responses_select on public.alert_responses for select to authenticated
  using (public.can_see_alert(alert_id));

create policy push_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Les écritures sensibles passent uniquement par les fonctions ci-dessous.
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.groups, public.memberships, public.join_requests,
  public.alerts, public.alert_responses, public.push_subscriptions from authenticated;
grant delete on public.memberships, public.push_subscriptions to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, trigger_mode, world_enabled) on public.profiles to authenticated;
revoke update on public.groups from authenticated;
grant update (name) on public.groups to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- ---------------------------------------------------------------------
-- Fonctions appelées par l'application
-- ---------------------------------------------------------------------
create function public.create_group(p_name text)
returns public.groups language plpgsql security definer set search_path = ''
as $$
declare g public.groups;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  if (select count(*) from public.memberships where user_id = (select auth.uid()) and role = 'owner') >= 50 then
    raise exception 'too_many_groups';
  end if;
  insert into public.groups (name, invite_code, created_by)
  values (btrim(p_name), public.generate_invite_code(), (select auth.uid()))
  returning * into g;
  insert into public.memberships (group_id, user_id, role) values (g.id, (select auth.uid()), 'owner');
  return g;
end $$;

create function public.request_join(p_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  g public.groups;
  r public.join_requests;
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into g from public.groups
   where invite_code = upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g'))
     and kind = 'private';
  if g.id is null then raise exception 'invalid_code'; end if;
  if exists (select 1 from public.memberships where group_id = g.id and user_id = uid) then
    raise exception 'already_member';
  end if;
  select * into r from public.join_requests where group_id = g.id and user_id = uid and status = 'pending';
  if r.id is null then
    if (select count(*) from public.join_requests where user_id = uid and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'rate_limited';
    end if;
    insert into public.join_requests (group_id, user_id) values (g.id, uid) returning * into r;
  end if;
  return jsonb_build_object('request_id', r.id, 'group_name', g.name, 'status', r.status);
end $$;

create function public.decide_join(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.join_requests;
begin
  select * into r from public.join_requests where id = p_request for update;
  if r.id is null or not public.is_group_admin(r.group_id) then raise exception 'forbidden'; end if;
  if r.status <> 'pending' then raise exception 'already_decided'; end if;
  update public.join_requests
     set status = case when p_approve then 'approved' else 'refused' end,
         decided_by = (select auth.uid()), decided_at = now()
   where id = p_request;
  if p_approve then
    insert into public.memberships (group_id, user_id, role) values (r.group_id, r.user_id, 'member')
    on conflict do nothing;
  end if;
end $$;

create function public.set_member_role(p_group uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_group_admin(p_group) then raise exception 'forbidden'; end if;
  if p_role not in ('admin','member') then raise exception 'invalid_role'; end if;
  update public.memberships set role = p_role
   where group_id = p_group and user_id = p_user and role <> 'owner';
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.regenerate_invite_code(p_group uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare c text;
begin
  if not public.is_group_admin(p_group) then raise exception 'forbidden'; end if;
  c := public.generate_invite_code();
  update public.groups set invite_code = c where id = p_group;
  return c;
end $$;

create function public.delete_group(p_group uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.memberships where group_id = p_group
                   and user_id = (select auth.uid()) and role = 'owner') then
    raise exception 'forbidden';
  end if;
  delete from public.groups where id = p_group;
end $$;

create function public.trigger_alert(
  p_group uuid, p_lat double precision default null, p_lng double precision default null,
  p_accuracy real default null, p_battery smallint default null)
returns public.alerts language plpgsql security definer set search_path = ''
as $$
declare
  a public.alerts;
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.is_group_member(p_group) then raise exception 'forbidden'; end if;
  if (select count(*) from public.alerts where sender_id = uid and created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'rate_limited';
  end if;
  -- RGPD : on efface les anciennes positions de cet utilisateur (> 7 jours)
  update public.alerts set lat = null, lng = null, accuracy = null, battery = null
   where sender_id = uid and created_at < now() - interval '7 days' and lat is not null;

  insert into public.alerts (sender_id, group_id, scope, lat, lng, accuracy, position_at, battery)
  values (uid, p_group, 'group', p_lat, p_lng, p_accuracy,
          case when p_lat is not null then now() end, p_battery)
  returning * into a;
  return a;
end $$;

create function public.update_alert_position(
  p_alert uuid, p_lat double precision, p_lng double precision,
  p_accuracy real default null, p_battery smallint default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.alerts
     set lat = p_lat, lng = p_lng, accuracy = p_accuracy, position_at = now(),
         battery = coalesce(p_battery, battery)
   where id = p_alert and sender_id = (select auth.uid()) and status = 'active';
end $$;

create function public.cancel_alert(p_alert uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare a public.alerts;
begin
  select * into a from public.alerts where id = p_alert and sender_id = (select auth.uid()) for update;
  if a.id is null then raise exception 'not_found'; end if;
  if a.status <> 'active' then return; end if;
  if now() > a.cancel_deadline + interval '15 seconds' then raise exception 'too_late'; end if;
  update public.alerts set status = 'cancelled', ended_at = now() where id = p_alert;
end $$;

create function public.end_alert(p_alert uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.alerts set status = 'ended', ended_at = now()
   where id = p_alert and sender_id = (select auth.uid()) and status = 'active';
end $$;

create function public.respond_alert(p_alert uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if p_status not in ('seen','coming') then raise exception 'invalid_status'; end if;
  if not public.can_see_alert(p_alert) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.alerts where id = p_alert and sender_id = uid) then return; end if;
  insert into public.alert_responses (alert_id, user_id, status) values (p_alert, uid, p_status)
  on conflict (alert_id, user_id) do update
     set status = case when public.alert_responses.status = 'coming' then 'coming' else excluded.status end,
         updated_at = now();
end $$;

create function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_endpoint !~ '^https://' then raise exception 'invalid_endpoint'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
  -- 10 appareils max par personne
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = uid
    order by created_at desc offset 10);
end $$;

-- Droits d'exécution : uniquement les personnes connectées
revoke execute on function
  public.is_group_member(uuid), public.is_group_admin(uuid), public.can_see_profile(uuid),
  public.can_see_alert(uuid), public.generate_invite_code(),
  public.create_group(text), public.request_join(text), public.decide_join(uuid, boolean),
  public.set_member_role(uuid, uuid, text), public.regenerate_invite_code(uuid),
  public.delete_group(uuid),
  public.trigger_alert(uuid, double precision, double precision, real, smallint),
  public.update_alert_position(uuid, double precision, double precision, real, smallint),
  public.cancel_alert(uuid), public.end_alert(uuid), public.respond_alert(uuid, text),
  public.save_push_subscription(text, text, text, text),
  public.handle_new_user()
from public, anon;

revoke execute on function public.generate_invite_code(), public.handle_new_user() from authenticated;

grant execute on function
  public.is_group_member(uuid), public.is_group_admin(uuid), public.can_see_profile(uuid),
  public.can_see_alert(uuid),
  public.create_group(text), public.request_join(text), public.decide_join(uuid, boolean),
  public.set_member_role(uuid, uuid, text), public.regenerate_invite_code(uuid),
  public.delete_group(uuid),
  public.trigger_alert(uuid, double precision, double precision, real, smallint),
  public.update_alert_position(uuid, double precision, double precision, real, smallint),
  public.cancel_alert(uuid), public.end_alert(uuid), public.respond_alert(uuid, text),
  public.save_push_subscription(text, text, text, text)
to authenticated;

-- ---------------------------------------------------------------------
-- Notifications : chaque événement appelle la fonction Edge `send-push`
-- côté serveur (pg_net), sans dépendre du téléphone de l'émetteur.
-- ---------------------------------------------------------------------
create function private.notify(p_payload jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url    text := (select value from private.app_config where key = 'functions_url');
  v_secret text := (select value from private.app_config where key = 'internal_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := p_payload,
    headers := jsonb_build_object('Content-Type','application/json','x-internal-secret', v_secret),
    timeout_milliseconds := 10000);
end $$;

create function private.on_alert_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform private.notify(jsonb_build_object('type','alert','alert_id',new.id)); return new; end $$;

create function private.on_alert_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'active' and new.status in ('cancelled','ended') then
    perform private.notify(jsonb_build_object('type','closed','alert_id',new.id));
  end if;
  return new;
end $$;

create function private.on_response_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'coming' and (tg_op = 'INSERT' or old.status <> 'coming') then
    perform private.notify(jsonb_build_object('type','response','alert_id',new.alert_id,'user_id',new.user_id));
  end if;
  return new;
end $$;

create function private.on_join_request_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(jsonb_build_object('type','join_request','request_id',new.id));
  elsif old.status = 'pending' and new.status <> 'pending' then
    perform private.notify(jsonb_build_object('type','join_decided','request_id',new.id));
  end if;
  return new;
end $$;

create trigger alerts_notify_insert after insert on public.alerts
  for each row execute function private.on_alert_insert();
create trigger alerts_notify_update after update of status on public.alerts
  for each row execute function private.on_alert_update();
create trigger alert_responses_notify after insert or update on public.alert_responses
  for each row execute function private.on_response_change();
create trigger join_requests_notify after insert or update on public.join_requests
  for each row execute function private.on_join_request_change();

-- ---------------------------------------------------------------------
-- Temps réel
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.alerts, public.alert_responses, public.join_requests, public.memberships;
