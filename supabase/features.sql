-- Rota features: push reminders, chore swaps, reactions, shopping list, expenses.
-- Additive only: new tables, functions and a daily job. Nothing existing changes,
-- so the live app keeps working while the new version is tested.

-- 1. Extra shared items per apartment (swaps, reactions, shopping, expenses, notification prefs).
--    Same shape as flat_items, in its own table so the live app never sees unknown kinds.
create table if not exists public.flat_extras (
  flat       text        not null references public.apartments(id) on delete cascade,
  col        text        not null check (col in ('swaps', 'reactions', 'shopping', 'expenses', 'prefs')),
  id         text        not null,
  data       jsonb       not null check (pg_column_size(data) <= 8000),
  updated_at timestamptz not null default now(),
  primary key (flat, col, id)
);
alter table public.flat_extras enable row level security;
drop policy if exists "open access" on public.flat_extras;
create policy "open access" on public.flat_extras for all to anon, authenticated using (true) with check (true);
alter table public.flat_extras replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.flat_extras;
exception when duplicate_object then null;
end $$;
grant select, insert, update, delete on public.flat_extras to anon, authenticated;

-- 2. Push subscriptions (one per phone/browser). Locked: the app only writes through functions.
create table if not exists public.push_subs (
  endpoint   text primary key,
  user_id    uuid not null references public.users(id) on delete cascade,
  sub        jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

create or replace function public.save_push_sub(p_user_id uuid, p_sub jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_sub->>'endpoint' is null or left(p_sub->>'endpoint', 8) <> 'https://' then
    raise exception 'bad subscription';
  end if;
  insert into push_subs (endpoint, user_id, sub) values (p_sub->>'endpoint', p_user_id, p_sub)
    on conflict (endpoint) do update set user_id = excluded.user_id, sub = excluded.sub;
end $$;

create or replace function public.delete_push_sub(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint;
$$;

revoke all on function public.save_push_sub(uuid, jsonb) from public;
revoke all on function public.delete_push_sub(text) from public;
grant execute on function public.save_push_sub(uuid, jsonb) to anon, authenticated;
grant execute on function public.delete_push_sub(text) to anon, authenticated;

-- 3. Server-only settings (push keys). No grants: only the push function can read it.
create table if not exists public.app_secrets (
  name  text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- 4. Daily chore reminder at 07:00 UTC (08:00 in Germany in winter, 09:00 in summer)
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule('rota-chore-reminders') where exists (select 1 from cron.job where jobname = 'rota-chore-reminders');
select cron.schedule(
  'rota-chore-reminders',
  '0 7 * * *',
  $$ select net.http_post(
       url := 'https://otlczjjjxsbllrtvilwl.supabase.co/functions/v1/rota-push',
       headers := jsonb_build_object('Content-Type', 'application/json',
                                     'x-rota-cron', (select value from public.app_secrets where name = 'cron_key')),
       body := '{"kind":"daily"}'::jsonb
     ) $$
);

-- 6. Let the push sender (service role) read what it needs. This project doesn't grant it by default.
grant select on public.app_secrets, public.users, public.apartments, public.apartment_members,
  public.join_requests, public.flat_items, public.flat_extras to service_role;
grant select, delete on public.push_subs to service_role;
