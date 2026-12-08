-- Rota admin portal (December 2026). Run once in Supabase > SQL Editor. Safe to run again.
--
-- Adds the database side of rota-task.netlify.app/admin:
--   * platform_admins: a locked list of who may use the portal (seeded with @dhaya)
--   * admin_* functions: every admin read and change runs here, on the server, and each
--     one first checks that the signed-in Rota account is a platform admin.
--     No table rules are loosened and the app's public key can't do anything new.
--   * app_errors + report_error(): the app reports crashes so the portal can show them

-- 1. Who may open the portal (locked table: no grants, no policies)
create table if not exists public.platform_admins (
  user_id  uuid primary key references public.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
insert into public.platform_admins (user_id)
  select id from public.users where username = 'dhaya'
  on conflict (user_id) do nothing;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = rota_uid())
$$;

create or replace function public.admin_check() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me uuid := rota_uid();
begin
  if me is null or not exists (select 1 from platform_admins where user_id = me) then
    raise exception 'Only the Rota admin can do this' using errcode = '42501';
  end if;
  return me;
end $$;

-- 2. Errors the app runs into (locked table, written only through report_error)
create table if not exists public.app_errors (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  user_id uuid,
  message text not null,
  source  text,
  url     text,
  ua      text
);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

create or replace function public.report_error(p_message text, p_source text, p_url text, p_ua text)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- A flood of errors can't fill the database: 30 a minute, newest 500 kept
  if (select count(*) from app_errors where at > now() - interval '1 minute') >= 30 then return; end if;
  insert into app_errors (user_id, message, source, url, ua)
    values (rota_uid(), left(coalesce(nullif(p_message, ''), 'Unknown error'), 500), left(p_source, 2000), left(p_url, 300), left(p_ua, 300));
  delete from app_errors where id < (select id from app_errors order by id desc offset 499 limit 1);
end $$;

-- 3. Everything the portal shows, in one call
create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_check();
  return json_build_object(
    'users', (select coalesce(json_agg(json_build_object(
        'id', u.id, 'username', u.username, 'display_name', u.display_name, 'avatar_url', u.avatar_url,
        'color', u.color, 'created_at', u.created_at,
        'failed', coalesce(p.failed, 0), 'locked_until', p.locked_until, 'has_pin', p.user_id is not null,
        'sessions', (select count(*) from sessions s where s.user_id = u.id),
        'last_login', (select max(s.created_at) from sessions s where s.user_id = u.id),
        'push', (select count(*) from push_subs ps where ps.user_id = u.id),
        'is_admin', exists (select 1 from platform_admins a where a.user_id = u.id)
      ) order by u.created_at desc), '[]'::json)
      from users u left join user_pins p on p.user_id = u.id),
    'flats', (select coalesce(json_agg(json_build_object(
        'id', a.id, 'name', a.name, 'admin_id', a.admin_id, 'created_at', a.created_at,
        'items', (select count(*) from flat_items i where i.flat = a.id) + (select count(*) from flat_extras e where e.flat = a.id),
        'chores', (select count(*) from flat_items i where i.flat = a.id and i.col = 'chores'),
        'last_activity', greatest((select max(updated_at) from flat_items i where i.flat = a.id),
                                  (select max(updated_at) from flat_extras e where e.flat = a.id))
      ) order by a.created_at desc), '[]'::json)
      from apartments a),
    'members', (select coalesce(json_agg(json_build_object(
        'apartment_id', m.apartment_id, 'user_id', m.user_id, 'role', m.role, 'away', m.away, 'joined_at', m.joined_at
      ) order by m.joined_at), '[]'::json) from apartment_members m),
    'requests', (select coalesce(json_agg(json_build_object(
        'id', r.id, 'apartment_id', r.apartment_id, 'user_id', r.user_id, 'status', r.status, 'created_at', r.created_at
      ) order by r.created_at desc), '[]'::json) from join_requests r where r.status = 'pending'),
    'push', (select coalesce(json_agg(json_build_object(
        'endpoint', ps.endpoint, 'user_id', ps.user_id, 'created_at', ps.created_at
      ) order by ps.created_at desc), '[]'::json) from push_subs ps),
    'activity', (select coalesce(json_agg(x order by x.updated_at desc), '[]'::json) from (
        select flat, col, id, updated_at,
               coalesce(data->>'title', data->>'label', data->>'choreTitle', data->>'emoji') as title,
               coalesce(data->>'doneBy', data->>'addedBy', data->>'createdBy', data->>'from', data->>'userId', data->>'paidBy') as by
        from (select flat, col, id, data, updated_at from flat_items
              union all select flat, col, id, data, updated_at from flat_extras) all_items
        order by updated_at desc limit 60) x),
    'daily', (select json_agg(json_build_object(
        'day', d::date,
        'signups', (select count(*) from users u where u.created_at::date = d::date),
        'flats', (select count(*) from apartments a where a.created_at::date = d::date),
        'changes', (select count(*) from flat_items i where i.updated_at::date = d::date)
                 + (select count(*) from flat_extras e where e.updated_at::date = d::date)
      ) order by d) from generate_series(current_date - 179, current_date, interval '1 day') d),
    'errors', (select coalesce(json_agg(json_build_object(
        'id', e.id, 'at', e.at, 'user_id', e.user_id, 'message', e.message, 'source', e.source, 'url', e.url, 'ua', e.ua
      ) order by e.id desc), '[]'::json) from (select * from app_errors order by id desc limit 100) e)
  );
end $$;

-- 4. Changes

-- Adds someone to a flat (and to every chore's rotation, the same way the app does).
-- With p_leave_others they leave any other flat, so this is a "move".
create or replace function public.admin_move_user(p_user uuid, p_flat text, p_role text default 'member', p_leave_others boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  old record; heir uuid; c record; i int := 0; r jsonb; r2 jsonb; n int; k int;
  wk text := to_char(date_trunc('week', now() at time zone 'Europe/Berlin'), 'YYYY-MM-DD');
begin
  perform admin_check();
  if p_role not in ('admin', 'member') then raise exception 'Role must be admin or member'; end if;
  if not exists (select 1 from users where id = p_user) then raise exception 'No such person'; end if;
  if not exists (select 1 from apartments where id = p_flat) then raise exception 'No flat with ID %', p_flat; end if;

  if p_leave_others then
    for old in select apartment_id from apartment_members where user_id = p_user and apartment_id <> p_flat loop
      delete from apartment_members where apartment_id = old.apartment_id and user_id = p_user;
      -- If they created that flat and others still live there, it passes to one of them
      if exists (select 1 from apartments where id = old.apartment_id and admin_id = p_user) then
        select user_id into heir from apartment_members where apartment_id = old.apartment_id
          order by (role = 'admin') desc, joined_at limit 1;
        if heir is not null then
          update apartments set admin_id = heir where id = old.apartment_id;
          update apartment_members set role = 'admin' where apartment_id = old.apartment_id and user_id = heir;
        end if;
      end if;
    end loop;
  end if;

  insert into apartment_members (apartment_id, user_id, role) values (p_flat, p_user, p_role)
    on conflict (apartment_id, user_id) do update set role = excluded.role;
  delete from join_requests where user_id = p_user and status = 'pending';

  -- Into every chore: weekly chores are spread so people get different ones each week
  for c in select id, data from flat_items
           where flat = p_flat and col = 'chores' and not (coalesce(data->'rotation', '[]'::jsonb) ? p_user::text)
           order by (data->>'createdAt')::numeric nulls first loop
    r := coalesce(c.data->'rotation', '[]'::jsonb) || to_jsonb(p_user::text);
    if coalesce(c.data->>'repeat', 'weekly') <> 'weekly' then
      update flat_items set data = jsonb_set(data, '{rotation}', r), updated_at = now()
        where flat = p_flat and col = 'chores' and id = c.id;
    else
      n := jsonb_array_length(r);
      k := i % n;
      select jsonb_agg(e order by ((o - 1 - k + n) % n)) into r2 from jsonb_array_elements(r) with ordinality t(e, o);
      update flat_items set data = data || jsonb_build_object('rotation', r2, 'anchorWeek', wk), updated_at = now()
        where flat = p_flat and col = 'chores' and id = c.id;
    end if;
    i := i + 1;
  end loop;
end $$;

create or replace function public.admin_remove_member(p_user uuid, p_flat text)
returns void language plpgsql security definer set search_path = public as $$
declare heir uuid;
begin
  perform admin_check();
  delete from apartment_members where apartment_id = p_flat and user_id = p_user;
  if exists (select 1 from apartments where id = p_flat and admin_id = p_user) then
    select user_id into heir from apartment_members where apartment_id = p_flat
      order by (role = 'admin') desc, joined_at limit 1;
    if heir is not null then
      update apartments set admin_id = heir where id = p_flat;
      update apartment_members set role = 'admin' where apartment_id = p_flat and user_id = heir;
    end if;
  end if;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_flat text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  if p_role not in ('admin', 'member') then raise exception 'Role must be admin or member'; end if;
  update apartment_members set role = p_role where apartment_id = p_flat and user_id = p_user;
end $$;

create or replace function public.admin_rename_flat(p_flat text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  if coalesce(trim(p_name), '') = '' or char_length(trim(p_name)) > 60 then raise exception 'Names are 1 to 60 characters'; end if;
  update apartments set name = trim(p_name) where id = p_flat;
end $$;

-- New flat ID; members, join requests, chores, history, money and settings move with it
create or replace function public.admin_change_flat_id(p_flat text, p_new text)
returns void language plpgsql security definer set search_path = public as $$
declare nid text := upper(trim(p_new));
begin
  perform admin_check();
  if nid !~ '^[A-Z0-9]{6}$' then raise exception 'Flat IDs are 6 letters or digits'; end if;
  if exists (select 1 from apartments where id = nid) then raise exception '% is already taken', nid; end if;
  if not exists (select 1 from apartments where id = p_flat) then raise exception 'No flat with ID %', p_flat; end if;
  insert into apartments (id, name, admin_id, created_at) select nid, name, admin_id, created_at from apartments where id = p_flat;
  insert into apartment_members (apartment_id, user_id, role, away, joined_at)
    select nid, user_id, role, away, joined_at from apartment_members where apartment_id = p_flat;
  insert into join_requests (apartment_id, user_id, status, created_at)
    select nid, user_id, status, created_at from join_requests where apartment_id = p_flat;
  insert into flat_items (flat, col, id, data, updated_at) select nid, col, id, data, updated_at from flat_items where flat = p_flat;
  insert into flat_extras (flat, col, id, data, updated_at) select nid, col, id, data, updated_at from flat_extras where flat = p_flat;
  delete from apartments where id = p_flat;
end $$;

create or replace function public.admin_delete_flat(p_flat text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  delete from apartments where id = p_flat; -- members, chores, history, money go with it
end $$;

create or replace function public.admin_unlock(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  update user_pins set failed = 0, locked_until = null where user_id = p_user;
end $$;

create or replace function public.admin_set_pin(p_user uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform admin_check();
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PINs are 4 digits'; end if;
  insert into user_pins (user_id, pin_hash) values (p_user, crypt(p_pin, gen_salt('bf')))
    on conflict (user_id) do update set pin_hash = excluded.pin_hash, failed = 0, locked_until = null;
end $$;

-- Logs the person out on every phone (they log in again with their PIN)
create or replace function public.admin_sign_out(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if admin_check() = p_user then raise exception 'Use Log out in the app to sign yourself out'; end if;
  delete from sessions where user_id = p_user;
end $$;

-- Same as Delete account in the app: flats they created pass to a flatmate
create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a record; heir uuid;
begin
  perform admin_check();
  if exists (select 1 from platform_admins where user_id = p_user) then raise exception 'Admin accounts can''t be deleted here'; end if;
  for a in select id from apartments where admin_id = p_user loop
    select user_id into heir from apartment_members where apartment_id = a.id and user_id <> p_user
      order by (role = 'admin') desc, joined_at limit 1;
    if heir is not null then
      update apartments set admin_id = heir where id = a.id;
      update apartment_members set role = 'admin' where apartment_id = a.id and user_id = heir;
    end if;
  end loop;
  delete from users where id = p_user;
end $$;

create or replace function public.admin_delete_push(p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  delete from push_subs where endpoint = p_endpoint;
end $$;

create or replace function public.admin_clear_errors()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  delete from app_errors;
end $$;

-- 5. Who can call what: only signed-in phones, and every admin_* function checks the admin list
do $$
declare f text;
begin
  foreach f in array array[
    'public.is_platform_admin()', 'public.admin_check()', 'public.admin_overview()',
    'public.admin_move_user(uuid, text, text, boolean)', 'public.admin_remove_member(uuid, text)',
    'public.admin_set_role(uuid, text, text)', 'public.admin_rename_flat(text, text)',
    'public.admin_change_flat_id(text, text)', 'public.admin_delete_flat(text)', 'public.admin_unlock(uuid)',
    'public.admin_set_pin(uuid, text)', 'public.admin_sign_out(uuid)', 'public.admin_delete_user(uuid)',
    'public.admin_delete_push(text)', 'public.admin_clear_errors()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.report_error(text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text) to anon, authenticated;

select username as portal_admin from public.users where id in (select user_id from public.platform_admins);
