-- Rota error tracking (December 2026). Run once in Supabase > SQL Editor, after admin.sql. Safe to run again.
--
-- The app reports what breaks on people's phones (crashes, failed promises, screens that fail to draw,
-- and failed database calls) so the admin portal can show them before anyone mentions it.
--   * app_errors gets the flat, the kind of error, a short device name, the page and the app version.
--     Messages are scrubbed of emails, tokens, keys and PINs here on the server, whatever the phone sends.
--   * Errors with the same message are grouped (fingerprint) and can be marked resolved. If a resolved
--     error happens again later, it shows up as "came back".
--   * The tables stay locked: nobody can read or write them directly. Phones write only through
--     report_error() (signed-in sessions only, rate-limited, size-capped) and only platform admins can
--     read or resolve, through admin_* functions.

-- 1. More detail on each error (old rows keep working)
alter table public.app_errors add column if not exists kind        text not null default 'crash';
alter table public.app_errors add column if not exists flat        text;
alter table public.app_errors add column if not exists device      text;
alter table public.app_errors add column if not exists page        text;
alter table public.app_errors add column if not exists release     text;
alter table public.app_errors add column if not exists fingerprint text;
alter table public.app_errors add column if not exists auth_uid    uuid; -- the phone's session, only for rate limits
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

-- Same error = same kind + same message once numbers and ids are taken out
create or replace function public.rota_error_fingerprint(p_kind text, p_message text) returns text
language sql immutable set search_path = public as $$
  select md5(coalesce(p_kind, 'crash') || ':' || regexp_replace(regexp_replace(lower(coalesce(p_message, '')),
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>', 'g'), '[0-9]+', '#', 'g'))
$$;

-- Takes out anything that looks like a secret or personal detail
create or replace function public.rota_scrub(p text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(p,
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '<email>', 'g'),
    'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*', '<token>', 'g'),
    '(sb_[a-z]+_[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{10,})', '<key>', 'g'),
    '((pin|password|token|apikey|api_key|authorization|secret)["'']?\s*[:=]\s*["'']?)[^\s"'',&}]+', '\1<hidden>', 'gi')
$$;

update public.app_errors set ua = null where device is null and ua is not null; -- full browser strings aren't kept any more
update public.app_errors set fingerprint = rota_error_fingerprint(kind, message) where fingerprint is null;
create index if not exists app_errors_at_idx on public.app_errors (at desc);
create index if not exists app_errors_fingerprint_idx on public.app_errors (fingerprint, at desc);
create index if not exists app_errors_auth_idx on public.app_errors (auth_uid, at desc);

-- 2. Resolved / not resolved, per group (locked like app_errors)
create table if not exists public.app_error_groups (
  fingerprint text primary key,
  resolved_at timestamptz,
  resolved_by uuid references public.users(id) on delete set null
);
alter table public.app_error_groups enable row level security;
revoke all on public.app_error_groups from anon, authenticated;

-- 3. The one way in for phones
create or replace function public.report_error(
  p_message text, p_source text, p_kind text, p_page text, p_device text, p_release text, p_flat text
) returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := rota_uid();
  phone uuid := auth.uid();
  k text := case when p_kind in ('crash', 'promise', 'render', 'network') then p_kind else 'crash' end;
  msg text := left(rota_scrub(coalesce(nullif(btrim(p_message), ''), 'Unknown error')), 300);
  fp text;
  fl text;
begin
  if phone is null then return; end if; -- only phones with a session
  -- Limits, so a broken phone (or someone messing about) can't flood the table
  if (select count(*) from app_errors where auth_uid = phone and at > now() - interval '1 minute') >= 10 then return; end if;
  if (select count(*) from app_errors where auth_uid = phone and at > now() - interval '1 hour') >= 60 then return; end if;
  if (select count(*) from app_errors where at > now() - interval '1 minute') >= 120 then return; end if;
  fp := rota_error_fingerprint(k, msg);
  -- The same error from the same phone within a minute counts once
  if exists (select 1 from app_errors where auth_uid = phone and fingerprint = fp and at > now() - interval '1 minute') then return; end if;
  -- The flat is only kept when this account really is in it
  if me is not null then
    select apartment_id into fl from apartment_members
     where user_id = me order by (apartment_id = p_flat) desc, joined_at limit 1;
  end if;
  insert into app_errors (user_id, auth_uid, kind, message, source, url, page, device, release, flat, fingerprint)
  values (me, phone, k, msg, left(rota_scrub(p_source), 4000), left(rota_scrub(p_page), 120), left(rota_scrub(p_page), 120),
          left(p_device, 80), left(p_release, 40), fl, fp);
  -- Keep the newest 5,000 and nothing older than 90 days
  delete from app_errors where at < now() - interval '90 days';
  delete from app_errors where id < (select id from app_errors order by id desc offset 4999 limit 1);
end $$;

-- Phones still running the previous version of the app call the old 4-argument form
create or replace function public.report_error(p_message text, p_source text, p_url text, p_ua text)
returns void language sql security definer set search_path = public as $$
  select report_error(p_message, p_source, 'crash', split_part(p_url, '?', 1), null, 'old', null)
$$;

-- 4. What the portal's Errors tab shows: one row per group, newest first, with the latest 20 events
create or replace function public.admin_errors() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform admin_check();
  return (select coalesce(json_agg(g order by g.open desc, g.last_seen desc), '[]'::json) from (
    select e.fingerprint,
           (array_agg(e.kind order by e.id desc))[1] as kind,
           (array_agg(e.message order by e.id desc))[1] as message,
           count(*) as count,
           count(*) filter (where e.at > now() - interval '24 hours') as count_24h,
           count(distinct e.user_id) as users,
           coalesce(array_agg(distinct e.user_id) filter (where e.user_id is not null), '{}') as user_ids,
           coalesce(array_agg(distinct e.flat) filter (where e.flat is not null), '{}') as flats,
           min(e.at) as first_seen,
           max(e.at) as last_seen,
           gr.resolved_at,
           gr.resolved_by,
           (gr.resolved_at is null or max(e.at) > gr.resolved_at) as open,
           (gr.resolved_at is not null and max(e.at) > gr.resolved_at) as came_back,
           (select json_agg(json_build_object('id', x.id, 'at', x.at, 'user_id', x.user_id, 'flat', x.flat, 'page', x.page,
                    'device', x.device, 'release', x.release, 'source', x.source) order by x.id desc)
              from (select * from app_errors x where x.fingerprint = e.fingerprint order by x.id desc limit 20) x) as events
      from app_errors e
      left join app_error_groups gr on gr.fingerprint = e.fingerprint
     group by e.fingerprint, gr.resolved_at, gr.resolved_by
     order by max(e.at) desc
     limit 200) g);
end $$;

create or replace function public.admin_resolve_error(p_fingerprint text, p_resolved boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := admin_check();
begin
  if p_resolved then
    insert into app_error_groups (fingerprint, resolved_at, resolved_by) values (p_fingerprint, now(), me)
    on conflict (fingerprint) do update set resolved_at = now(), resolved_by = me;
  else
    update app_error_groups set resolved_at = null, resolved_by = null where fingerprint = p_fingerprint;
  end if;
end $$;

create or replace function public.admin_delete_error(p_fingerprint text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  delete from app_errors where fingerprint = p_fingerprint;
  delete from app_error_groups where fingerprint = p_fingerprint;
end $$;

create or replace function public.admin_clear_errors()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform admin_check();
  delete from app_errors;
  delete from app_error_groups;
end $$;

-- 5. Who can call what
revoke all on function public.rota_error_fingerprint(text, text) from public, anon, authenticated;
revoke all on function public.rota_scrub(text) from public, anon, authenticated;
revoke all on function public.report_error(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.report_error(text, text, text, text, text, text, text) to authenticated;
revoke all on function public.report_error(text, text, text, text) from public, anon;
grant execute on function public.report_error(text, text, text, text) to authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.admin_errors()', 'public.admin_resolve_error(text, boolean)',
                           'public.admin_delete_error(text)', 'public.admin_clear_errors()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
