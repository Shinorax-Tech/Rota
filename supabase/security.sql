-- Rota security upgrade. Run once in Supabase > SQL Editor.
-- Keeps the light username + PIN login, but:
--   * PINs move out of the readable users table into a locked table, stored hashed (bcrypt)
--   * sign-up, log-in and PIN change go through server functions
--   * 5 wrong PINs lock an account for 5 minutes (stops PIN guessing)
--   * photo uploads are capped at 1 MB and images only
--   * chore/task rows are capped in size

create extension if not exists pgcrypto with schema extensions;

-- 1. Locked PIN table: no policies, no grants, so the app key can't read or write it
create table if not exists public.user_pins (
  user_id      uuid primary key references public.users(id) on delete cascade,
  pin_hash     text not null,
  failed       int  not null default 0,
  locked_until timestamptz
);
alter table public.user_pins enable row level security;
revoke all on public.user_pins from anon, authenticated;

-- Move existing PINs over (hashed), then drop the readable column
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'users' and column_name = 'pin') then
    insert into public.user_pins (user_id, pin_hash)
      select id, extensions.crypt(pin, extensions.gen_salt('bf')) from public.users
      on conflict (user_id) do nothing;
    alter table public.users drop column pin;
  end if;
end $$;

-- 2. Sign up: creates the account and its hashed PIN; returns the new user id
create or replace function public.sign_up(p_username text, p_display_name text, p_pin text, p_avatar_url text, p_color text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  insert into users (username, display_name, avatar_url, color)
    values (p_username, left(p_display_name, 40), p_avatar_url, p_color)
    returning id into new_id;
  insert into user_pins (user_id, pin_hash) values (new_id, crypt(p_pin, gen_salt('bf')));
  return new_id;
end $$;

-- 3. Log in: returns {"id": ...} or {"error": "no_user" | "bad_pin" | "locked"}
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
    return json_build_object('id', u);
  end if;
  update user_pins
    set failed = case when failed + 1 >= 5 then 0 else failed + 1 end,
        locked_until = case when failed + 1 >= 5 then now() + interval '5 minutes' else null end
    where user_id = u;
  return json_build_object('error', 'bad_pin');
end $$;

-- 4. Change PIN: needs the current PIN; returns true when changed
create or replace function public.set_pin(p_user_id uuid, p_old_pin text, p_new_pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if p_new_pin !~ '^[0-9]{4}$' then return false; end if;
  select pin_hash into h from user_pins where user_id = p_user_id;
  if h is null or h <> crypt(p_old_pin, h) then return false; end if;
  update user_pins set pin_hash = crypt(p_new_pin, gen_salt('bf')), failed = 0, locked_until = null
    where user_id = p_user_id;
  return true;
end $$;

revoke all on function public.sign_up(text, text, text, text, text) from public;
revoke all on function public.log_in(text, text) from public;
revoke all on function public.set_pin(uuid, text, text) from public;
grant execute on function public.sign_up(text, text, text, text, text) to anon, authenticated;
grant execute on function public.log_in(text, text) to anon, authenticated;
grant execute on function public.set_pin(uuid, text, text) to anon, authenticated;

-- 5. Size limits on text the app stores
alter table public.users drop constraint if exists users_display_name_len;
alter table public.users add constraint users_display_name_len check (char_length(display_name) <= 40);
alter table public.apartments drop constraint if exists apartments_name_len;
alter table public.apartments add constraint apartments_name_len check (char_length(name) <= 60);
alter table public.flat_items drop constraint if exists flat_items_data_size;
alter table public.flat_items add constraint flat_items_data_size check (pg_column_size(data) <= 8000);

-- 6. Photos: 1 MB max, images only, and no overwriting someone else's photo
update storage.buckets
  set file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'avatars';
drop policy if exists "avatars open update" on storage.objects;

