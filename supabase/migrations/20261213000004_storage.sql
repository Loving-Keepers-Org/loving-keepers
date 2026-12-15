-- Private storage for caregiver documents and photos.
-- Files open only through short-lived signed links made by server code (settings.signed_url_ttl_seconds).
-- Object paths start with the caregiver id: "<caregiver_id>/<file>".

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('caregiver-documents', 'caregiver-documents', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png']),
  ('caregiver-photos', 'caregiver-photos', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "caregiver uploads into own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id in ('caregiver-documents', 'caregiver-photos')
    and (storage.foldername(name))[1] = (select private.current_caregiver_id())::text
  );

create policy "caregiver reads own files" on storage.objects
  for select to authenticated using (
    bucket_id in ('caregiver-documents', 'caregiver-photos')
    and (storage.foldername(name))[1] = (select private.current_caregiver_id())::text
  );

create policy "caregiver replaces own photo" on storage.objects
  for update to authenticated using (
    bucket_id = 'caregiver-photos'
    and (storage.foldername(name))[1] = (select private.current_caregiver_id())::text
  );

create policy "caregiver deletes own files" on storage.objects
  for delete to authenticated using (
    bucket_id in ('caregiver-documents', 'caregiver-photos')
    and (storage.foldername(name))[1] = (select private.current_caregiver_id())::text
  );

create policy "staff read caregiver files" on storage.objects
  for select to authenticated using (
    bucket_id in ('caregiver-documents', 'caregiver-photos') and (select private.is_staff())
  );

create policy "staff delete caregiver files" on storage.objects
  for delete to authenticated using (
    bucket_id in ('caregiver-documents', 'caregiver-photos') and (select private.is_staff())
  );
