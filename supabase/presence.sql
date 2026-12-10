-- Rota Pass C: Home / Out status for each flatmate. Run once in Supabase > SQL Editor,
-- after membership.sql. Safe to run again. Nothing here deletes data.
--
-- Each flatmate shows as Home or Out, just so the others know. It is information only:
-- the chore rota never looks at it. (The separate "On a break" switch, the old `away`
-- column, is still what takes someone out of the rota.)
--
-- Only the status and when it was set are stored. If someone lets Rota use their
-- location, their phone compares it with the home spot saved on that same phone and only
-- sends "home" or "out". No coordinates ever reach the database.

-- 1. The status lives on the membership row
alter table public.apartment_members add column if not exists presence text;
alter table public.apartment_members add column if not exists presence_at timestamptz;

-- 'on_way' is allowed already for "On the way home" later; the app doesn't offer it yet
alter table public.apartment_members drop constraint if exists apartment_members_presence;
alter table public.apartment_members add constraint apartment_members_presence
  check (presence is null or presence in ('home', 'out', 'on_way'));

-- 2. Everyone sets their own status, nobody else's
create or replace function public.set_presence(p_flat text, p_status text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid();
begin
  if me is null then return 'not_member'; end if;
  if p_status is not null and p_status not in ('home', 'out', 'on_way') then return 'bad_status'; end if;
  update apartment_members set presence = p_status, presence_at = now()
   where apartment_id = p_flat and user_id = me;
  if not found then return 'not_member'; end if;
  return 'ok';
end $$;

revoke execute on function public.set_presence(text, text) from public, anon;
grant execute on function public.set_presence(text, text) to authenticated;

-- 3. The same rule for direct updates: your own status only. Everything else in this
--    guard is unchanged from membership.sql.
create or replace function public.guard_member_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.apartment_id is distinct from old.apartment_id or new.user_id is distinct from old.user_id then
      raise exception 'Memberships can''t be moved';
    end if;
    if new.role is distinct from old.role then
      raise exception 'Admin changes need your PIN in the app';
    end if;
    if (new.presence is distinct from old.presence or new.presence_at is distinct from old.presence_at)
       and old.user_id is distinct from rota_uid() then
      raise exception 'You can only set your own status';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_member_update on public.apartment_members;
create trigger guard_member_update before update on public.apartment_members
  for each row execute function public.guard_member_update();

-- Check: should show 3 rows that all say ok
select 'presence column' as check, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'apartment_members' and column_name = 'presence') then 'ok' else 'MISSING' end as result
union all
select 'set_presence', case when to_regprocedure('public.set_presence(text,text)') is not null then 'ok' else 'MISSING' end
union all
select 'guard trigger', case when exists (select 1 from pg_trigger where tgname = 'guard_member_update' and not tgisinternal) then 'ok' else 'MISSING' end;
