-- Flat tasks schema. Light "auth" by design: open access for the anon key.
-- Accounts are a username + 4-digit PIN. After this file, run security.sql: it moves
-- PINs into a locked, hashed table and adds the sign_up / log_in / set_pin functions.

-- Accounts
create table if not exists public.users (
  id           uuid primary key default gen_random_uuid(),
  username     text not null unique check (username ~ '^[a-z0-9_.]{2,24}$'),
  display_name text not null,
  pin          text not null check (pin ~ '^[0-9]{4}$'),
  avatar_url   text,
  color        text not null default '#0d9488',
  created_at   timestamptz not null default now()
);

-- Apartments, with a short shareable id like "K7Q2MX"
create table if not exists public.apartments (
  id         text primary key check (id ~ '^[A-Z0-9]{6}$'),
  name       text not null,
  admin_id   uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.apartment_members (
  apartment_id text not null references public.apartments(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  role         text not null default 'member' check (role in ('admin', 'member')),
  away         boolean not null default false,
  joined_at    timestamptz not null default now(),
  primary key (apartment_id, user_id)
);

create table if not exists public.join_requests (
  id           uuid primary key default gen_random_uuid(),
  apartment_id text not null references public.apartments(id) on delete cascade,
  user_id      uuid not null references public.users(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at   timestamptz not null default now(),
  unique (apartment_id, user_id)
);

-- Chores, completions and one-off tasks for each apartment, stored as JSON
create table if not exists public.flat_items (
  flat       text        not null references public.apartments(id) on delete cascade,
  col        text        not null check (col in ('chores', 'completions', 'tasks')),
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (flat, col, id)
);

-- Open access for the app's anon/publishable key
do $$
declare t text;
begin
  foreach t in array array['users', 'apartments', 'apartment_members', 'join_requests', 'flat_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "open access" on public.%I', t);
    execute format('create policy "open access" on public.%I for all to anon, authenticated using (true) with check (true)', t);
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Public bucket for profile pictures
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "avatars open read" on storage.objects;
create policy "avatars open read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'avatars');
drop policy if exists "avatars open upload" on storage.objects;
create policy "avatars open upload" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'avatars');
drop policy if exists "avatars open update" on storage.objects;
create policy "avatars open update" on storage.objects
  for update to anon, authenticated using (bucket_id = 'avatars') with check (bucket_id = 'avatars');

-- Let the app's anon/publishable key use the tables
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
