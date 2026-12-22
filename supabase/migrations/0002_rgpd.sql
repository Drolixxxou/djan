-- =====================================================================
-- Vie privée (RGPD)
--  1. Positions GPS effacées automatiquement après 7 jours (tâche planifiée)
--  2. Une personne qui rejoint un groupe ne voit pas les alertes passées
--  3. Suppression de son compte depuis l'application
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Effacement automatique, toutes les heures
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

create function private.purge_old_positions()
returns void language sql security definer set search_path = ''
as $$
  update public.alerts
     set lat = null, lng = null, accuracy = null, battery = null, position_at = null
   where created_at < now() - interval '7 days'
     and (lat is not null or lng is not null or accuracy is not null
          or battery is not null or position_at is not null);
$$;
revoke execute on function private.purge_old_positions() from public;

select cron.schedule('purge-positions-7-jours', '17 * * * *', 'select private.purge_old_positions()');

-- Une vieille alerte jamais terminée ne doit pas recevoir de nouvelle position.
create or replace function public.update_alert_position(
  p_alert uuid, p_lat double precision, p_lng double precision,
  p_accuracy real default null, p_battery smallint default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.alerts
     set lat = p_lat, lng = p_lng, accuracy = p_accuracy, position_at = now(),
         battery = coalesce(p_battery, battery)
   where id = p_alert and sender_id = (select auth.uid()) and status = 'active'
     and created_at > now() - interval '7 days';
end $$;

-- ---------------------------------------------------------------------
-- 2. Qui voit une alerte : les membres présents quand elle a été lancée,
--    et les nouveaux membres seulement tant qu'elle est en cours (12 h).
-- ---------------------------------------------------------------------
create function public.can_see_group_alert(p_group uuid, p_created timestamptz, p_status text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.memberships m
                 where m.group_id = p_group and m.user_id = (select auth.uid())
                   and (m.created_at <= p_created
                        or (p_status = 'active' and p_created > now() - interval '12 hours')))
$$;
revoke execute on function public.can_see_group_alert(uuid, timestamptz, text) from public, anon;
grant execute on function public.can_see_group_alert(uuid, timestamptz, text) to authenticated;

alter policy alerts_select on public.alerts
  using (sender_id = (select auth.uid())
         or (group_id is not null and public.can_see_group_alert(group_id, created_at, status)));

create or replace function public.can_see_alert(aid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.alerts a
                 where a.id = aid
                   and (a.sender_id = (select auth.uid())
                        or (a.group_id is not null
                            and public.can_see_group_alert(a.group_id, a.created_at, a.status))))
$$;

-- ---------------------------------------------------------------------
-- 3. Suppression du compte et de toutes ses données (effet immédiat).
--    Les groupes dont la personne est créatrice passent à un admin, sinon
--    au plus ancien membre ; un groupe sans autre membre est supprimé.
-- ---------------------------------------------------------------------
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid  uuid := (select auth.uid());
  gid  uuid;
  heir uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.alerts where sender_id = uid and status = 'active'
               and created_at > now() - interval '12 hours') then
    raise exception 'active_alert';
  end if;

  for gid in select group_id from public.memberships where user_id = uid and role = 'owner' loop
    select m.user_id into heir from public.memberships m
     where m.group_id = gid and m.user_id <> uid
     order by (m.role = 'admin') desc, m.created_at limit 1;
    if heir is null then
      delete from public.groups where id = gid;
    else
      update public.memberships set role = 'owner' where group_id = gid and user_id = heir;
    end if;
  end loop;

  -- Profil, groupes, alertes, réponses et appareils partent en cascade.
  delete from auth.users where id = uid;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
