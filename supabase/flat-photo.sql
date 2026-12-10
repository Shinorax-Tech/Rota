-- Rota: a photo for the flat, shown on the flat name at the top right and in the flat
-- menu. Run once in Supabase > SQL Editor, after lockdown.sql. Safe to run again.
--
-- The photo lives in a private Storage bucket, one folder per flat ("<flat>/<uuid>.jpg").
-- Everyone in the flat can see it. Only the flat's admins can upload, replace or remove
-- it. The app crops and shrinks it to a small JPEG before uploading; the bucket refuses
-- anything over 1 MB or that isn't a JPEG.

-- 1. The flat row points at its photo (null = no photo, the Rota logo shows instead)
alter table public.apartments add column if not exists photo text;

-- The photo must sit in this flat's own folder
alter table public.apartments drop constraint if exists apartments_photo_path;
alter table public.apartments add constraint apartments_photo_path check (
  photo is null or photo ~ ('^' || id || '/[0-9a-f-]{36}\.jpg$')
);

-- (Changing it goes through the existing "apartments update" rule: flat admins only.)

-- 2. The private bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flat-photos', 'flat-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- 3. Who can do what with the files
drop policy if exists "flat photos read" on storage.objects;
create policy "flat photos read" on storage.objects for select to authenticated
  using (bucket_id = 'flat-photos' and (storage.foldername(name))[1] in (select my_flats()));

drop policy if exists "flat photos upload" on storage.objects;
create policy "flat photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'flat-photos' and is_flat_admin((storage.foldername(name))[1]));

drop policy if exists "flat photos delete" on storage.objects;
create policy "flat photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'flat-photos' and is_flat_admin((storage.foldername(name))[1]));
