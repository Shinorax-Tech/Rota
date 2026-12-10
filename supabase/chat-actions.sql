-- Rota flat chat: edit messages and react to them. Run once in Supabase > SQL Editor,
-- after chat.sql. Safe to run again.
--
-- Only the person who wrote a message can edit it (the text only), and only flat
-- members can see and add reactions. You can only add or remove your own reactions.

-- 1. Editing: the text can change, nothing else; the server stamps when
alter table public.flat_messages add column if not exists edited_at timestamptz;

create or replace function public.flat_messages_edit_stamp() returns trigger
language plpgsql as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  -- Belt and braces on top of the column grant below
  new.id := old.id; new.flat := old.flat; new.author := old.author; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists flat_messages_edit_stamp on public.flat_messages;
create trigger flat_messages_edit_stamp before update on public.flat_messages
  for each row execute function public.flat_messages_edit_stamp();

grant update (body) on public.flat_messages to authenticated;

drop policy if exists "chat edit own" on public.flat_messages;
create policy "chat edit own" on public.flat_messages for update to authenticated
  using (author = rota_uid() and flat in (select my_flats()))
  with check (author = rota_uid() and flat in (select my_flats()));

-- 2. Reactions: one row per person per emoji per message
create table if not exists public.flat_message_reactions (
  message_id uuid not null references public.flat_messages(id) on delete cascade,
  flat       text not null references public.apartments(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists flat_message_reactions_flat on public.flat_message_reactions (flat);

alter table public.flat_message_reactions enable row level security;
revoke all on public.flat_message_reactions from anon, authenticated;
grant select, insert, delete on public.flat_message_reactions to authenticated;

drop policy if exists "reactions read" on public.flat_message_reactions;
create policy "reactions read" on public.flat_message_reactions for select to authenticated
  using (flat in (select my_flats()));

-- The message must be in the same flat, so nobody can react across flats
drop policy if exists "reactions add" on public.flat_message_reactions;
create policy "reactions add" on public.flat_message_reactions for insert to authenticated
  with check (
    user_id = rota_uid()
    and flat in (select my_flats())
    and exists (select 1 from public.flat_messages m where m.id = message_id and m.flat = flat_message_reactions.flat)
  );

drop policy if exists "reactions remove own" on public.flat_message_reactions;
create policy "reactions remove own" on public.flat_message_reactions for delete to authenticated
  using (user_id = rota_uid());

-- 3. Live updates for edits (flat_messages is already published) and reactions
do $$
begin
  alter publication supabase_realtime add table public.flat_message_reactions;
exception when duplicate_object then null;
end $$;
