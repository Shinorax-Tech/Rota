-- Rota flat chat: photos. Run once in Supabase > SQL Editor, after chat.sql and
-- chat-actions.sql. Safe to run again.
--
-- Photos live in a private Storage bucket, one folder per flat ("<flat>/<uuid>.jpg").
-- Only members of that flat can see or upload them. Only the person who sent a photo
-- can delete it. The app shrinks each photo to about 200 KB before uploading; the
-- bucket refuses anything over 1 MB or that isn't a JPEG. No videos.

-- 1. Messages can carry one photo, with or without text
alter table public.flat_messages add column if not exists photo text;

alter table public.flat_messages drop constraint if exists flat_messages_body_check;
alter table public.flat_messages drop constraint if exists flat_messages_body_or_photo;
alter table public.flat_messages add constraint flat_messages_body_or_photo check (
  char_length(btrim(body)) <= 2000
  and (char_length(btrim(body)) >= 1 or photo is not null)
);

-- The photo must sit in this flat's own folder
alter table public.flat_messages drop constraint if exists flat_messages_photo_path;
alter table public.flat_messages add constraint flat_messages_photo_path check (
  photo is null or photo ~ ('^' || flat || '/[0-9a-f-]{36}\.jpg$')
);

-- (Edits can still only change the text: chat-actions.sql grants update on body alone.)

-- 2. The private bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- 3. Who can do what with the files
drop policy if exists "chat photos read" on storage.objects;
create policy "chat photos read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and (storage.foldername(name))[1] in (select my_flats()));

drop policy if exists "chat photos upload" on storage.objects;
create policy "chat photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photos' and (storage.foldername(name))[1] in (select my_flats()));

-- Delete: the sender of the message the photo is in, or whoever uploaded a photo that
-- never made it into a message (e.g. the send failed)
drop policy if exists "chat photos delete own" on storage.objects;
create policy "chat photos delete own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-photos'
    and (storage.foldername(name))[1] in (select my_flats())
    and (
      exists (select 1 from public.flat_messages m where m.photo = storage.objects.name and m.author = rota_uid())
      or (owner_id = auth.uid()::text and not exists (select 1 from public.flat_messages m where m.photo = storage.objects.name))
    )
  );
