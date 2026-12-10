-- Rota Pass C: receipts and invoices on expenses. Run once in Supabase > SQL Editor,
-- after lockdown.sql. Safe to run again. Nothing here deletes data.
--
-- Photos of receipts and PDF bills live in a private Storage bucket, one folder per flat
-- ("<flat>/<uuid>.jpg" or ".pdf"). Everyone in the flat can see them and add them. Only
-- the person who uploaded a file can delete it. The app shrinks photos before uploading;
-- the bucket refuses anything over 5 MB, and anything that isn't a JPEG or a PDF.
-- (Reading the amount off a receipt happens on the phone itself, so nothing else is needed.)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'application/pdf'];

drop policy if exists "receipts read" on storage.objects;
create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] in (select my_flats()));

drop policy if exists "receipts upload" on storage.objects;
create policy "receipts upload" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] in (select my_flats())
    and name ~ '^[A-Z0-9]+/[0-9a-f-]{36}\.(jpg|pdf)$'
  );

drop policy if exists "receipts delete own" on storage.objects;
create policy "receipts delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and owner_id = auth.uid()::text and (storage.foldername(name))[1] in (select my_flats()));

-- Check: should show 2 rows that both say ok
select 'receipts bucket' as check, case when exists (select 1 from storage.buckets where id = 'receipts' and not public) then 'ok' else 'MISSING' end as result
union all
select 'receipts rules', case when (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'receipts %') = 3 then 'ok' else 'MISSING' end;
