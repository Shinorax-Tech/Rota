-- Rota Pass B: leaving, removing flatmates, admin changes, handing the flat over and
-- feedback when someone deletes their account. Safe to run more than once.
-- Paste into Supabase > SQL Editor and press Run. Nothing here deletes data.
--
-- 1. PIN checks for privileged actions. Removing a flatmate, making someone admin or
--    taking admin away, and handing the flat to someone else now need the PIN of the
--    person doing it. Wrong PINs count towards the same lock-out as logging in.
-- 2. Leave flat: anyone can leave. The creator hands the flat over first.
-- 3. Hand the flat over (transfer ownership): only the creator, to someone in the flat.
-- 4. Leaving or being removed takes the person out of every chore's rotation and
--    cancels their open swap requests. Everyone else's turns stay exactly as they were:
--    the rota already skipped people who aren't in the flat, so no one's week moves.
-- 5. Delete account can carry an optional reason and note (no name, no username),
--    which the admin portal shows under Feedback.
-- 6. The old direct ways around these checks are closed: role and owner changes and
--    removing someone else only work through the functions below.

-- 1 ── PIN check shared by every privileged action ───────────────────────────
-- 'ok', 'bad_pin' or 'locked'. Not callable from the app on its own.
create or replace function public.rota_check_pin(p_user uuid, p_pin text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare p user_pins; n int;
begin
  select * into p from user_pins where user_id = p_user;
  if p is null then return 'bad_pin'; end if;
  if p.locked_until > now() then return 'locked'; end if;
  if p.pin_hash = crypt(coalesce(p_pin, ''), p.pin_hash) then
    update user_pins set failed = 0, locked_until = null where user_id = p_user and failed <> 0;
    return 'ok';
  end if;
  n := coalesce(p.failed, 0) + 1;
  update user_pins
     set failed = n,
         locked_until = case
           when n % 5 <> 0 then null
           when n >= 15 then now() + interval '1 day'
           when n >= 10 then now() + interval '1 hour'
           else now() + interval '5 minutes'
         end
   where user_id = p_user;
  return 'bad_pin';
end $$;
revoke all on function public.rota_check_pin(uuid, text) from public, anon, authenticated;

-- Takes someone out of a flat: membership, chore rotations, open swaps
create or replace function public.rota_drop_member(p_flat text, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from apartment_members where apartment_id = p_flat and user_id = p_user;
  update flat_items
     set data = jsonb_set(data, '{rotation}', coalesce(
           (select jsonb_agg(e) from jsonb_array_elements(data->'rotation') e where e #>> '{}' <> p_user::text),
           '[]'::jsonb)),
         updated_at = now()
   where flat = p_flat and col = 'chores' and data->'rotation' ? p_user::text;
  update flat_extras
     set data = data || jsonb_build_object('status', 'cancelled', 'answeredAt', (extract(epoch from now()) * 1000)::bigint),
         updated_at = now()
   where flat = p_flat and col = 'swaps' and data->>'status' = 'pending'
     and (data->>'from' = p_user::text or data->>'to' = p_user::text);
end $$;
revoke all on function public.rota_drop_member(text, uuid) from public, anon, authenticated;

-- 2 ── Remove a flatmate (admins, with their own PIN) ─────────────────────────
-- Returns 'ok', 'bad_pin', 'locked', 'not_allowed', 'creator' or 'not_member'
create or replace function public.remove_flatmate(p_flat text, p_user uuid, p_pin text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid(); r text;
begin
  if me is null or not is_flat_admin(p_flat) or p_user = me then return 'not_allowed'; end if;
  if exists (select 1 from apartments where id = p_flat and admin_id = p_user) then return 'creator'; end if;
  if not exists (select 1 from apartment_members where apartment_id = p_flat and user_id = p_user) then return 'not_member'; end if;
  r := rota_check_pin(me, p_pin);
  if r <> 'ok' then return r; end if;
  perform rota_drop_member(p_flat, p_user);
  return 'ok';
end $$;

-- 3 ── Make admin / take admin away (admins, with their own PIN) ──────────────
create or replace function public.set_flatmate_role(p_flat text, p_users uuid[], p_role text, p_pin text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid(); r text;
begin
  if p_role not in ('admin', 'member') then return 'not_allowed'; end if;
  if me is null or not is_flat_admin(p_flat) then return 'not_allowed'; end if;
  r := rota_check_pin(me, p_pin);
  if r <> 'ok' then return r; end if;
  update apartment_members set role = p_role
   where apartment_id = p_flat and user_id = any(p_users)
     and user_id <> (select admin_id from apartments where id = p_flat); -- the creator stays admin
  return 'ok';
end $$;

-- 4 ── Leave the flat (anyone; the creator hands it over first) ───────────────
-- Returns 'ok', 'not_member', 'hand_over' (creator with flatmates) or 'alone' (creator, nobody else)
create or replace function public.leave_flat(p_flat text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid();
begin
  if me is null or not exists (select 1 from apartment_members where apartment_id = p_flat and user_id = me) then
    return 'not_member';
  end if;
  if exists (select 1 from apartments where id = p_flat and admin_id = me) then
    if exists (select 1 from apartment_members where apartment_id = p_flat and user_id <> me) then return 'hand_over'; end if;
    return 'alone';
  end if;
  perform rota_drop_member(p_flat, me);
  return 'ok';
end $$;

-- 5 ── Hand the flat over (creator only, with their PIN) ──────────────────────
-- The new owner becomes admin; the old one stays admin and can leave afterwards.
create or replace function public.transfer_ownership(p_flat text, p_to uuid, p_pin text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid(); r text;
begin
  if me is null or not exists (select 1 from apartments where id = p_flat and admin_id = me) or p_to = me then
    return 'not_allowed';
  end if;
  if not exists (select 1 from apartment_members where apartment_id = p_flat and user_id = p_to) then return 'not_member'; end if;
  r := rota_check_pin(me, p_pin);
  if r <> 'ok' then return r; end if;
  update apartments set admin_id = p_to where id = p_flat;
  update apartment_members set role = 'admin' where apartment_id = p_flat and user_id in (p_to, me);
  return 'ok';
end $$;

-- 6 ── Feedback when someone deletes their account ───────────────────────────
-- Anonymous on purpose: the account is gone, so only the answer is kept.
create table if not exists public.account_feedback (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  reason  text check (char_length(reason) <= 60),
  note    text check (char_length(note) <= 1000),
  days    int -- how long the account existed
);
alter table public.account_feedback enable row level security;
revoke all on public.account_feedback from anon, authenticated;

-- Delete your account, with an optional reason and note. Wrong PINs count towards the lock-out.
-- Returns 'ok', 'bad_pin' or 'locked'.
create or replace function public.delete_account(p_pin text, p_reason text, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid(); r text; a record; heir uuid;
begin
  if me is null then return 'not_allowed'; end if;
  r := rota_check_pin(me, p_pin);
  if r <> 'ok' then return r; end if;
  if nullif(trim(coalesce(p_reason, '')), '') is not null or nullif(trim(coalesce(p_note, '')), '') is not null then
    insert into account_feedback (reason, note, days)
      values (left(nullif(trim(p_reason), ''), 60), left(nullif(trim(p_note), ''), 1000),
              (select extract(day from now() - created_at)::int from users where id = me));
  end if;
  for a in select id from apartments where admin_id = me loop
    select user_id into heir from apartment_members
      where apartment_id = a.id and user_id <> me
      order by (role = 'admin') desc, joined_at limit 1;
    if heir is not null then
      update apartments set admin_id = heir where id = a.id;
      update apartment_members set role = 'admin' where apartment_id = a.id and user_id = heir;
    end if;
  end loop;
  for a in select apartment_id from apartment_members where user_id = me loop
    perform rota_drop_member(a.apartment_id, me);
  end loop;
  delete from users where id = me; -- sessions, memberships and PIN go with it
  return 'ok';
end $$;

-- The older one-argument version (still used by phones that haven't updated yet)
create or replace function public.delete_account(p_pin text)
returns boolean language sql security definer set search_path = public as $$
  select delete_account(p_pin, null, null) = 'ok'
$$;

-- Delete an apartment: same as before, but wrong PINs now count towards the lock-out
create or replace function public.delete_apartment(p_id text, p_pin text)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := rota_uid();
begin
  if me is null or not exists (select 1 from apartments where id = p_id and admin_id = me) then return false; end if;
  if rota_check_pin(me, p_pin) <> 'ok' then return false; end if;
  delete from apartments where id = p_id; -- members, chores, history, money go with it
  return true;
end $$;

-- Admin portal: the feedback list (platform admins only)
create or replace function public.admin_account_feedback()
returns json language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  return coalesce((select json_agg(f order by f.at desc) from (select * from account_feedback order by at desc limit 200) f), '[]'::json);
end $$;

revoke all on function public.remove_flatmate(text, uuid, text), public.set_flatmate_role(text, uuid[], text, text),
  public.leave_flat(text), public.transfer_ownership(text, uuid, text), public.delete_account(text, text, text),
  public.delete_account(text), public.delete_apartment(text, text), public.admin_account_feedback() from public, anon;
grant execute on function public.remove_flatmate(text, uuid, text), public.set_flatmate_role(text, uuid[], text, text),
  public.leave_flat(text), public.transfer_ownership(text, uuid, text), public.delete_account(text, text, text),
  public.delete_account(text), public.delete_apartment(text, text), public.admin_account_feedback() to authenticated;

-- 7 ── Close the direct ways around the PIN ──────────────────────────────────
-- Roles only change through set_flatmate_role (database functions run as the owner, not 'authenticated')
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
  end if;
  return new;
end $$;

-- The owner only changes through transfer_ownership
create or replace function public.guard_apartment_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and new.admin_id is distinct from old.admin_id then
    raise exception 'Handing the flat over needs your PIN in the app';
  end if;
  return new;
end $$;

-- You can take yourself out of a flat; taking someone else out goes through remove_flatmate
drop policy if exists "members remove" on public.apartment_members;
create policy "members remove" on public.apartment_members for delete to authenticated using (user_id = rota_uid());

-- Check: should show 6 rows that all say ok
select 'remove_flatmate' as check, case when to_regprocedure('public.remove_flatmate(text,uuid,text)') is not null then 'ok' else 'MISSING' end as result
union all
select 'set_flatmate_role', case when to_regprocedure('public.set_flatmate_role(text,uuid[],text,text)') is not null then 'ok' else 'MISSING' end
union all
select 'leave_flat', case when to_regprocedure('public.leave_flat(text)') is not null then 'ok' else 'MISSING' end
union all
select 'transfer_ownership', case when to_regprocedure('public.transfer_ownership(text,uuid,text)') is not null then 'ok' else 'MISSING' end
union all
select 'delete_account with feedback', case when to_regprocedure('public.delete_account(text,text,text)') is not null then 'ok' else 'MISSING' end
union all
select 'only you can remove yourself directly', case when exists (select 1 from pg_policies where tablename = 'apartment_members' and policyname = 'members remove' and qual not like '%is_flat_admin%') then 'ok' else 'MISSING' end;
