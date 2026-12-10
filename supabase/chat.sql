-- Rota flat chat: one group chat per flat. Run once in Supabase > SQL Editor,
-- after lockdown.sql (it uses rota_uid() and my_flats() from there). Safe to run again.
--
-- Only members of a flat can read its messages or post in it, and you can only post
-- as yourself. Messages can't be edited; you can delete your own.

create table if not exists public.flat_messages (
  id         uuid primary key default gen_random_uuid(),
  flat       text not null references public.apartments(id) on delete cascade,
  -- Kept when someone deletes their account; the app shows "Former flatmate"
  author     uuid references public.users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists flat_messages_flat_time on public.flat_messages (flat, created_at desc);

-- The server sets the time, so nobody can post into the past or the future
create or replace function public.flat_messages_stamp() returns trigger
language plpgsql as $$
begin
  new.created_at := now();
  return new;
end $$;
drop trigger if exists flat_messages_stamp on public.flat_messages;
create trigger flat_messages_stamp before insert on public.flat_messages
  for each row execute function public.flat_messages_stamp();

alter table public.flat_messages enable row level security;
revoke all on public.flat_messages from anon, authenticated;
grant select, insert, delete on public.flat_messages to authenticated;

drop policy if exists "chat read" on public.flat_messages;
create policy "chat read" on public.flat_messages for select to authenticated
  using (flat in (select my_flats()));

drop policy if exists "chat post" on public.flat_messages;
create policy "chat post" on public.flat_messages for insert to authenticated
  with check (flat in (select my_flats()) and author = rota_uid());

drop policy if exists "chat delete own" on public.flat_messages;
create policy "chat delete own" on public.flat_messages for delete to authenticated
  using (author = rota_uid() and flat in (select my_flats()));

-- Live updates: new messages reach everyone in the flat straight away
-- (Realtime checks the same "chat read" rule before sending a row to a phone)
do $$
begin
  alter publication supabase_realtime add table public.flat_messages;
exception when duplicate_object then null;
end $$;
