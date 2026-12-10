-- Rota security fixes from the 10 December 2026 check. Safe to run more than once.
-- Paste into Supabase > SQL Editor and press Run. Nothing here deletes data.
--
-- 1. PIN guessing: a 4-digit PIN used to allow 5 guesses every 5 minutes forever, so
--    someone who knew a username could try every PIN in about a week. Now the waits grow:
--    5 wrong PINs = 5 minutes, 10 = 1 hour, 15 or more = 1 day. A correct PIN resets it.
-- 2. Chat photos: a message can only point at a photo the sender uploaded, so nobody can
--    attach (and then delete) a flatmate's photo.
-- 3. Profile photos: capped at 2 MB each (the app sends small cropped photos already).
-- 4. Two chat helper functions get a fixed search_path (Supabase advisor warning).

-- 1 ── PIN lockout that grows ──────────────────────────────────────────────
create or replace function public.log_in(p_username text, p_pin text)
returns json
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare u uuid; p user_pins; n int;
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
  -- The count is only cleared by a correct PIN (or an admin unlock), so the waits add up
  n := coalesce(p.failed, 0) + 1;
  update user_pins
     set failed = n,
         locked_until = case
           when n % 5 <> 0 then null
           when n >= 15 then now() + interval '1 day'
           when n >= 10 then now() + interval '1 hour'
           else now() + interval '5 minutes'
         end
   where user_id = u;
  return json_build_object('error', 'bad_pin');
end $$;

-- 2 ── A chat message can only carry a photo its sender uploaded ────────────
drop policy if exists "chat post" on public.flat_messages;
create policy "chat post" on public.flat_messages
  for insert to authenticated
  with check (
    flat in (select my_flats())
    and author = rota_uid()
    and (
      photo is null
      or exists (
        select 1 from storage.objects o
         where o.bucket_id = 'chat-photos' and o.name = flat_messages.photo
           and o.owner_id = (auth.uid())::text
      )
    )
  );

-- 3 ── Profile photos: 2 MB each ───────────────────────────────────────────
update storage.buckets set file_size_limit = 2097152 where id = 'avatars';

-- 4 ── Fixed search_path on the chat trigger functions ──────────────────────
alter function public.flat_messages_stamp() set search_path = public;
alter function public.flat_messages_edit_stamp() set search_path = public;

-- Check: should show 4 rows that all say ok
select 'log_in grows the lockout' as check, case when pg_get_functiondef('public.log_in(text,text)'::regprocedure) like '%1 day%' then 'ok' else 'MISSING' end as result
union all
select 'chat post checks the photo owner', case when exists (select 1 from pg_policies where tablename = 'flat_messages' and policyname = 'chat post' and with_check like '%owner_id%') then 'ok' else 'MISSING' end
union all
select 'avatars 2 MB limit', case when (select file_size_limit from storage.buckets where id = 'avatars') = 2097152 then 'ok' else 'MISSING' end
union all
select 'chat triggers search_path', case when (select count(*) from pg_proc where proname in ('flat_messages_stamp', 'flat_messages_edit_stamp') and proconfig is not null) = 2 then 'ok' else 'MISSING' end;
