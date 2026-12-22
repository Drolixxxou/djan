-- =====================================================================
-- Âge et accord parental (RGPD art. 8, loi Informatique et Libertés art. 45)
--  - chacun déclare son âge ; l'âge n'est jamais visible des autres membres
--  - moins de 15 ans : il faut l'accord d'un parent, donné depuis SON compte
--      a) l'enfant indique l'e-mail du parent, qui reçoit un lien ;
--      b) ou le parent ajoute lui-même l'enfant et lui donne un code.
--  - tant qu'il n'y a pas d'accord : ni groupe, ni demande d'adhésion
--  - un enfant déjà membre d'un groupe avant cette règle garde l'alerte
--    pendant l'attente (sécurité), sauf si le parent refuse.
-- =====================================================================

create table private.ages (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  age         smallint not null check (age between 1 and 99),
  declared_at timestamptz not null default now()
);

create table private.parent_consents (
  id              uuid primary key default gen_random_uuid(),
  child_id        uuid not null references auth.users(id) on delete cascade,
  parent_id       uuid references auth.users(id) on delete set null,
  parent_email    text,                       -- effacé dès que le parent a répondu
  method          text not null check (method in ('email','parent')),
  status          text not null default 'pending' check (status in ('pending','approved','refused','replaced')),
  text_version    text,                       -- version du texte accepté par le parent
  child_agreed_at timestamptz,
  created_at      timestamptz not null default now(),
  decided_at      timestamptz
);
create index parent_consents_child_idx  on private.parent_consents(child_id, created_at desc);
create index parent_consents_parent_idx on private.parent_consents(parent_id);
create index parent_consents_email_idx  on private.parent_consents(parent_email) where status = 'pending';

create table private.child_codes (
  code         text primary key,
  parent_id    uuid not null references auth.users(id) on delete cascade,
  child_id     uuid references auth.users(id) on delete cascade,
  name         text not null,
  age          smallint not null,
  text_version text,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '48 hours',
  used_at      timestamptz
);
create index child_codes_parent_idx on private.child_codes(parent_id);

-- ---------------------------------------------------------------------
-- Aides internes
-- ---------------------------------------------------------------------
create function private.age_now(p_user uuid)
returns int language sql stable security definer set search_path = ''
as $$
  select age + floor(extract(epoch from now() - declared_at) / 31557600)::int
    from private.ages where user_id = p_user
$$;

create function private.needs_parent(p_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.age_now(p_user) < 15, false)
     and not exists (select 1 from private.parent_consents where child_id = p_user and status = 'approved')
$$;

create function private.is_blocked(p_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.needs_parent(p_user)
     and (not exists (select 1 from public.memberships where user_id = p_user)
          or coalesce((select status from private.parent_consents where child_id = p_user and status <> 'replaced'
                       order by created_at desc limit 1), '') = 'refused')
$$;

create function private.check_parent() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if private.is_blocked(new.user_id) then raise exception 'parent_required'; end if;
  return new;
end $$;

create trigger memberships_check_parent before insert on public.memberships
  for each row execute function private.check_parent();
create trigger join_requests_check_parent before insert on public.join_requests
  for each row execute function private.check_parent();

-- Suppression d'un compte (par soi-même, ou par le parent d'un enfant)
create function private.delete_account(p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  gid  uuid;
  heir uuid;
begin
  if exists (select 1 from public.alerts where sender_id = p_user and status = 'active'
               and created_at > now() - interval '12 hours') then
    raise exception 'active_alert';
  end if;
  for gid in select group_id from public.memberships where user_id = p_user and role = 'owner' loop
    select m.user_id into heir from public.memberships m
     where m.group_id = gid and m.user_id <> p_user
     order by (m.role = 'admin') desc, m.created_at limit 1;
    if heir is null then
      delete from public.groups where id = gid;
    else
      update public.memberships set role = 'owner' where group_id = gid and user_id = heir;
    end if;
  end loop;
  delete from auth.users where id = p_user;
end $$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  perform private.delete_account((select auth.uid()));
end $$;

-- ---------------------------------------------------------------------
-- Côté enfant (et tout le monde pour l'âge)
-- ---------------------------------------------------------------------
create function public.age_status()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  a   int;
  c   private.parent_consents;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  a := private.age_now(uid);
  if a is null then
    return jsonb_build_object('age', null, 'status', 'unknown', 'blocked', false, 'parent_email', null);
  end if;
  select * into c from private.parent_consents where child_id = uid and status <> 'replaced'
   order by created_at desc limit 1;
  return jsonb_build_object(
    'age', a,
    'status', case when not private.needs_parent(uid) then 'ok' else coalesce(c.status, 'none') end,
    'blocked', private.is_blocked(uid),
    'parent_email', case when c.status = 'pending' then c.parent_email end);
end $$;

-- L'âge ne se déclare qu'une fois : sinon un enfant bloqué n'aurait qu'à se vieillir.
create function public.declare_age(p_age int)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_age is null or p_age not between 1 and 99 then raise exception 'invalid_age'; end if;
  insert into private.ages (user_id, age) values (uid, p_age) on conflict do nothing;
  if (select age from private.ages where user_id = uid) <> p_age then raise exception 'age_already_set'; end if;
end $$;

create function public.request_parent_consent(p_email text, p_name text, p_parents_agree boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.needs_parent(uid) then raise exception 'forbidden'; end if;
  if p_parents_agree is not true then raise exception 'parents_must_agree'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(v_email) > 254 then raise exception 'invalid_email'; end if;
  if v_email = (select lower(email) from auth.users where id = uid) then raise exception 'own_email'; end if;
  if (select count(*) from private.parent_consents where child_id = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate_limited';
  end if;
  if btrim(coalesce(p_name, '')) <> '' then
    update public.profiles set display_name = left(btrim(p_name), 40) where id = uid and display_name = '';
  end if;
  update private.parent_consents set status = 'replaced', parent_email = null
   where child_id = uid and status in ('pending', 'refused');
  insert into private.parent_consents (child_id, parent_email, method, child_agreed_at)
  values (uid, v_email, 'email', now()) returning id into v_id;
  perform private.notify(jsonb_build_object('type', 'parent_consent', 'consent_id', v_id));
end $$;

-- ---------------------------------------------------------------------
-- Côté parent : seul le propriétaire (vérifié) de l'adresse peut répondre
-- ---------------------------------------------------------------------
create function private.require_adult()
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(private.age_now(uid), 0) < 18 then raise exception 'not_adult'; end if;
  return uid;
end $$;

create function public.pending_consents()
returns table (id uuid, child_name text, child_email text, child_age int, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id, p.display_name, child.email::text, private.age_now(c.child_id), c.created_at
    from private.parent_consents c
    join auth.users me    on me.id = (select auth.uid()) and me.email_confirmed_at is not null
                         and lower(me.email) = c.parent_email
    join auth.users child on child.id = c.child_id and child.id <> me.id
    join public.profiles p on p.id = c.child_id
   where c.status = 'pending'
   order by c.created_at
$$;

create function public.decide_consent(p_id uuid, p_approve boolean, p_version text)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := private.require_adult();
begin
  if not exists (select 1 from public.pending_consents() c where c.id = p_id) then raise exception 'not_found'; end if;
  update private.parent_consents
     set status = case when p_approve then 'approved' else 'refused' end,
         parent_id = uid, parent_email = null, text_version = left(p_version, 40), decided_at = now()
   where id = p_id and status = 'pending';
end $$;

create function public.my_children()
returns table (child_id uuid, name text, age int, since timestamptz, can_manage boolean)
language sql stable security definer set search_path = ''
as $$
  select c.child_id, p.display_name, private.age_now(c.child_id), c.decided_at, private.age_now(c.child_id) < 15
    from private.parent_consents c join public.profiles p on p.id = c.child_id
   where c.parent_id = (select auth.uid()) and c.status = 'approved'
   order by c.decided_at
$$;

create function public.add_child(p_name text, p_age int, p_version text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  uid    uuid := private.require_adult();
  v_code text;
begin
  if p_age is null or p_age not between 1 and 14 then raise exception 'not_child'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'invalid_name'; end if;
  if (select count(*) from private.child_codes where parent_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  v_code := public.generate_invite_code();
  insert into private.child_codes (code, parent_id, name, age, text_version)
  values (v_code, uid, btrim(p_name), p_age, left(p_version, 40));
  return v_code;
end $$;

create function private.require_my_child(p_child uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.my_children() c where c.child_id = p_child and c.can_manage) then
    raise exception 'forbidden';
  end if;
end $$;

-- Nouveau code pour reconnecter l'enfant (nouveau téléphone, déconnexion)
create function public.new_child_code(p_child uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  uid    uuid := private.require_adult();
  v_code text;
begin
  perform private.require_my_child(p_child);
  if (select count(*) from private.child_codes where parent_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  delete from private.child_codes where child_id = p_child and used_at is null;
  v_code := public.generate_invite_code();
  insert into private.child_codes (code, parent_id, child_id, name, age)
  select v_code, uid, p_child, p.display_name, private.age_now(p_child) from public.profiles p where p.id = p_child;
  return v_code;
end $$;

-- Retirer son accord = supprimer le compte de l'enfant et ses données
create function public.delete_child(p_child uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  perform private.require_my_child(p_child);
  perform private.delete_account(p_child);
end $$;

-- ---------------------------------------------------------------------
-- Réservé aux fonctions Edge (service_role)
-- ---------------------------------------------------------------------
create function public.consent_target(p_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('email', c.parent_email, 'child_name', p.display_name,
           'parent_id', (select u.id from auth.users u where lower(u.email) = c.parent_email limit 1))
    from private.parent_consents c join public.profiles p on p.id = c.child_id
   where c.id = p_id and c.status = 'pending'
$$;

create function public.claim_child_code(p_code text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('child_id', child_id) from private.child_codes
   where code = p_code and used_at is null and expires_at > now()
$$;

create function public.finish_child_code(p_code text, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare c private.child_codes;
begin
  select * into c from private.child_codes
   where code = p_code and used_at is null and expires_at > now() for update;
  if c.code is null or (c.child_id is not null and c.child_id <> p_user) then raise exception 'invalid_code'; end if;
  if c.child_id is null then
    insert into private.ages (user_id, age, declared_at) values (p_user, c.age, c.created_at);
    update public.profiles set display_name = c.name where id = p_user;
    insert into private.parent_consents
      (child_id, parent_id, method, status, text_version, child_agreed_at, created_at, decided_at)
    values (p_user, c.parent_id, 'parent', 'approved', c.text_version, now(), c.created_at, c.created_at);
  end if;
  update private.child_codes set used_at = now(), child_id = p_user where code = p_code;
end $$;

-- ---------------------------------------------------------------------
-- Ménage quotidien : comptes d'enfants jamais autorisés après 30 jours
-- (sans groupe), et codes périmés.
-- ---------------------------------------------------------------------
create function private.purge_unapproved()
returns void language sql security definer set search_path = ''
as $$
  delete from private.child_codes where expires_at < now() - interval '1 day';
  delete from auth.users u using private.ages a
   where a.user_id = u.id and a.declared_at < now() - interval '30 days'
     and private.needs_parent(u.id)
     and not exists (select 1 from public.memberships m where m.user_id = u.id)
     and not exists (select 1 from private.parent_consents c
                      where c.child_id = u.id and c.created_at > now() - interval '30 days');
  -- Demandes restées sans réponse : l'e-mail du parent ne doit pas traîner.
  delete from private.parent_consents
   where status in ('pending', 'replaced') and created_at < now() - interval '30 days';
  -- Parents invités qui n'ont jamais ouvert le lien.
  delete from auth.users
   where invited_at < now() - interval '30 days' and email_confirmed_at is null and last_sign_in_at is null;
$$;
select cron.schedule('purge-comptes-sans-accord', '43 3 * * *', 'select private.purge_unapproved()');

-- ---------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------
revoke execute on all functions in schema private from public;

revoke execute on function
  public.age_status(), public.declare_age(int), public.request_parent_consent(text, text, boolean),
  public.pending_consents(), public.decide_consent(uuid, boolean, text), public.my_children(),
  public.add_child(text, int, text), public.new_child_code(uuid), public.delete_child(uuid),
  public.consent_target(uuid), public.claim_child_code(text), public.finish_child_code(text, uuid)
from public, anon, authenticated;

grant execute on function
  public.age_status(), public.declare_age(int), public.request_parent_consent(text, text, boolean),
  public.pending_consents(), public.decide_consent(uuid, boolean, text), public.my_children(),
  public.add_child(text, int, text), public.new_child_code(uuid), public.delete_child(uuid)
to authenticated;

grant execute on function
  public.consent_target(uuid), public.claim_child_code(text), public.finish_child_code(text, uuid)
to service_role;
