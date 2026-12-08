-- Rota data lock-down. Run once in Supabase > SQL Editor, AFTER turning on
-- Authentication > Sign In / Providers > "Allow anonymous sign-ins".
--
-- Before: the app's public key could read and change every flat's data.
-- After:  each phone gets its own Supabase session (an anonymous sign-in, no email),
--         log-in with username + PIN ties that session to a Rota account, and
--         every table only shows and changes rows of the flats you belong to.
--
-- Phones that were already logged in keep their login: the first phone of each
-- person that opens Rota within 7 days is linked automatically. Other phones ask
-- for the PIN once. Safe to run again.

-- 1. Sessions: which Supabase session belongs to which Rota account (locked table)
create table if not exists public.sessions (
  auth_uid   uuid primary key references auth.users(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.sessions enable row level security;
revoke all on public.sessions from anon, authenticated;

-- When this lock-down started, for the 7-day automatic link of existing logins
create table if not exists public.lockdown_info (id int primary key default 1, started_at timestamptz not null default now());
alter table public.lockdown_info enable row level security;
revoke all on public.lockdown_info from anon, authenticated;
insert into public.lockdown_info (id) values (1) on conflict (id) do nothing;

-- 2. Helpers the rules use (security definer so they can read the locked tables)
create or replace function public.rota_uid() returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from sessions where auth_uid = auth.uid()
$$;

create or replace function public.my_flats() returns setof text
language sql stable security definer set search_path = public as $$
  select apartment_id from apartment_members where user_id = rota_uid()
$$;

create or replace function public.is_flat_admin(p_flat text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from apartment_members where apartment_id = p_flat and user_id = rota_uid() and role = 'admin')
      or exists (select 1 from apartments where id = p_flat and admin_id = rota_uid())
$$;

create or replace function public.link_me(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into sessions (auth_uid, user_id) values (auth.uid(), p_user)
    on conflict (auth_uid) do update set user_id = excluded.user_id;
end $$;
revoke all on function public.link_me(uuid) from public, anon, authenticated;

-- 3. Sign-up and log-in now also tie this phone's session to the account
create or replace function public.sign_up(p_username text, p_display_name text, p_pin text, p_avatar_url text, p_color text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  insert into users (username, display_name, avatar_url, color)
    values (p_username, left(p_display_name, 40), p_avatar_url, p_color)
    returning id into new_id;
  insert into user_pins (user_id, pin_hash) values (new_id, crypt(p_pin, gen_salt('bf')));
  perform link_me(new_id);
  return new_id;
end $$;

create or replace function public.log_in(p_username text, p_pin text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare u uuid; p user_pins;
begin
  select id into u from users where username = p_username;
  if u is null then return json_build_object('error', 'no_user'); end if;
  select * into p from user_pins where user_id = u;
  if p is null then return json_build_object('error', 'bad_pin'); end if;
  if p.locked_until > now() then return json_build_object('error', 'locked'); end if;
  if p.pin_hash = crypt(p_pin, p.pin_hash) then
    update user_pins set failed = 0, locked_until = null where user_id = u;
    perform link_me(u);
    return json_build_object('id', u);
  end if;
  update user_pins
    set failed = case when failed + 1 >= 5 then 0 else failed + 1 end,
        locked_until = case when failed + 1 >= 5 then now() + interval '5 minutes' else null end
    where user_id = u;
  return json_build_object('error', 'bad_pin');
end $$;

-- Keeps an existing login: true when this session is (now) linked to p_user_id
create or replace function public.link_session(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from sessions where auth_uid = auth.uid() and user_id = p_user_id) then return true; end if;
  -- Grace period: the first phone of an existing account is linked without the PIN
  if now() < (select started_at + interval '7 days' from lockdown_info where id = 1)
     and exists (select 1 from users where id = p_user_id and created_at < (select started_at from lockdown_info where id = 1))
     and not exists (select 1 from sessions where user_id = p_user_id) then
    perform link_me(p_user_id);
    return true;
  end if;
  return false;
end $$;

create or replace function public.log_out() returns void
language sql security definer set search_path = public as $$
  delete from sessions where auth_uid = auth.uid()
$$;

-- PIN change only for your own account
create or replace function public.set_pin(p_user_id uuid, p_old_pin text, p_new_pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if p_user_id is distinct from rota_uid() then return false; end if;
  if p_new_pin !~ '^[0-9]{4}$' then return false; end if;
  select pin_hash into h from user_pins where user_id = p_user_id;
  if h is null or h <> crypt(p_old_pin, h) then return false; end if;
  update user_pins set pin_hash = crypt(p_new_pin, gen_salt('bf')), failed = 0, locked_until = null
    where user_id = p_user_id;
  return true;
end $$;

-- Push subscriptions only for your own account
create or replace function public.save_push_sub(p_user_id uuid, p_sub jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user_id is distinct from rota_uid() then raise exception 'not signed in'; end if;
  if p_sub->>'endpoint' is null or left(p_sub->>'endpoint', 8) <> 'https://' then
    raise exception 'bad subscription';
  end if;
  insert into push_subs (endpoint, user_id, sub) values (p_sub->>'endpoint', p_user_id, p_sub)
    on conflict (endpoint) do update set user_id = excluded.user_id, sub = excluded.sub;
end $$;

-- What the log-in screen shows before you're signed in: name, photo and colour only
create or replace function public.public_profile(p_username text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('display_name', display_name, 'avatar_url', avatar_url, 'color', color)
  from users where username = p_username
$$;

-- Whether an apartment ID exists (for invite links and join requests)
create or replace function public.apartment_exists(p_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from apartments where id = upper(p_id))
$$;

-- Delete your account (needs your PIN). If you created a flat that others still
-- live in, it passes to another member instead of being deleted with you.
create or replace function public.delete_account(p_pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := rota_uid(); h text; a record; heir uuid;
begin
  if me is null then return false; end if;
  select pin_hash into h from user_pins where user_id = me;
  if h is null or h <> crypt(p_pin, h) then return false; end if;
  for a in select id from apartments where admin_id = me loop
    select user_id into heir from apartment_members
      where apartment_id = a.id and user_id <> me
      order by (role = 'admin') desc, joined_at limit 1;
    if heir is not null then
      update apartments set admin_id = heir where id = a.id;
      update apartment_members set role = 'admin' where apartment_id = a.id and user_id = heir;
    end if;
  end loop;
  delete from users where id = me; -- sessions, memberships and PIN go with it
  return true;
end $$;

-- Delete an apartment and everything in it (only its creator, needs the PIN)
create or replace function public.delete_apartment(p_id text, p_pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := rota_uid(); h text;
begin
  if me is null or not exists (select 1 from apartments where id = p_id and admin_id = me) then return false; end if;
  select pin_hash into h from user_pins where user_id = me;
  if h is null or h <> crypt(p_pin, h) then return false; end if;
  delete from apartments where id = p_id; -- members, chores, history, money go with it
  return true;
end $$;

revoke all on function public.rota_uid(), public.my_flats(), public.is_flat_admin(text),
  public.link_session(uuid), public.log_out(), public.public_profile(text), public.apartment_exists(text),
  public.delete_account(text), public.delete_apartment(text, text) from public;
grant execute on function public.rota_uid(), public.my_flats(), public.is_flat_admin(text),
  public.link_session(uuid), public.log_out(), public.delete_account(text), public.delete_apartment(text, text)
  to authenticated;
grant execute on function public.public_profile(text), public.apartment_exists(text) to anon, authenticated;
-- Signing up, logging in and push need a session now
revoke execute on function public.sign_up(text, text, text, text, text), public.log_in(text, text),
  public.set_pin(uuid, text, text), public.save_push_sub(uuid, jsonb), public.delete_push_sub(text) from anon;
grant execute on function public.sign_up(text, text, text, text, text), public.log_in(text, text),
  public.set_pin(uuid, text, text), public.save_push_sub(uuid, jsonb), public.delete_push_sub(text) to authenticated;

-- 4. Rules: replace "open access" with "only your flats"
do $$
declare t text;
begin
  foreach t in array array['users', 'apartments', 'apartment_members', 'join_requests', 'flat_items', 'flat_extras'] loop
    execute format('drop policy if exists "open access" on public.%I', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- People: yourself, your flatmates, and people asking to join a flat you run
drop policy if exists "users read" on public.users;
create policy "users read" on public.users for select to authenticated using (
  id = rota_uid()
  or id in (select user_id from apartment_members where apartment_id in (select my_flats()))
  or id in (select user_id from join_requests where is_flat_admin(apartment_id))
);
drop policy if exists "users update self" on public.users;
create policy "users update self" on public.users for update to authenticated
  using (id = rota_uid()) with check (id = rota_uid());

-- Apartments: yours, and the one you asked to join
drop policy if exists "apartments read" on public.apartments;
create policy "apartments read" on public.apartments for select to authenticated using (
  id in (select my_flats())
  or id in (select apartment_id from join_requests where user_id = rota_uid())
);
drop policy if exists "apartments create" on public.apartments;
create policy "apartments create" on public.apartments for insert to authenticated with check (admin_id = rota_uid());
drop policy if exists "apartments update" on public.apartments;
create policy "apartments update" on public.apartments for update to authenticated
  using (is_flat_admin(id)) with check (is_flat_admin(id));

-- Members: see your flat; join with an invite link; admins add people who asked
drop policy if exists "members read" on public.apartment_members;
create policy "members read" on public.apartment_members for select to authenticated using (
  user_id = rota_uid() or apartment_id in (select my_flats())
);
drop policy if exists "members add" on public.apartment_members;
create policy "members add" on public.apartment_members for insert to authenticated with check (
  (user_id = rota_uid() and role = 'member')
  or (user_id = rota_uid() and role = 'admin' and exists (select 1 from apartments a where a.id = apartment_id and a.admin_id = rota_uid()))
  or (is_flat_admin(apartment_id) and exists (select 1 from join_requests r where r.apartment_id = apartment_members.apartment_id and r.user_id = apartment_members.user_id))
);
drop policy if exists "members update" on public.apartment_members;
create policy "members update" on public.apartment_members for update to authenticated
  using (apartment_id in (select my_flats())) with check (apartment_id in (select my_flats()));
drop policy if exists "members remove" on public.apartment_members;
create policy "members remove" on public.apartment_members for delete to authenticated using (
  user_id = rota_uid() or is_flat_admin(apartment_id)
);

-- Join requests: your own, and the ones for flats you run
drop policy if exists "requests read" on public.join_requests;
create policy "requests read" on public.join_requests for select to authenticated using (
  user_id = rota_uid() or is_flat_admin(apartment_id)
);
drop policy if exists "requests create" on public.join_requests;
create policy "requests create" on public.join_requests for insert to authenticated with check (user_id = rota_uid());
drop policy if exists "requests update" on public.join_requests;
create policy "requests update" on public.join_requests for update to authenticated
  using (user_id = rota_uid() or is_flat_admin(apartment_id))
  with check (user_id = rota_uid() or is_flat_admin(apartment_id));
drop policy if exists "requests remove" on public.join_requests;
create policy "requests remove" on public.join_requests for delete to authenticated using (
  user_id = rota_uid() or is_flat_admin(apartment_id)
);

-- Chores, ticks, tasks, swaps, reactions, shopping, money, settings: your flats only
drop policy if exists "flat items" on public.flat_items;
create policy "flat items" on public.flat_items for all to authenticated
  using (flat in (select my_flats())) with check (flat in (select my_flats()));
drop policy if exists "flat extras" on public.flat_extras;
create policy "flat extras" on public.flat_extras for all to authenticated
  using (flat in (select my_flats())) with check (flat in (select my_flats()));

-- 5. Photos: anyone can view (they're public links), only signed-in phones can upload
drop policy if exists "avatars open read" on storage.objects;
drop policy if exists "avatars open upload" on storage.objects;
drop policy if exists "avatars upload" on storage.objects;
create policy "avatars upload" on storage.objects for insert to authenticated with check (bucket_id = 'avatars');
