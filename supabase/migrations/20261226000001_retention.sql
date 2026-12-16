-- Build step 12: the privacy notice says documents of caregiver applicants who were not accepted are
-- deleted after 6 months. The daily job lists them here, removes the files from storage, then calls
-- forget_documents to delete the records (each deletion is in the audit log).

-- Files due: ID, certificates and photo of caregivers rejected more than 6 months ago and still rejected.
create or replace function public.retention_due_files()
returns table (bucket text, storage_path text, document_id uuid, caregiver_id uuid)
language sql stable security definer
set search_path = ''
as $$
  with due as (
    select c.id, c.photo_path
    from public.caregivers c
    where c.status = 'rejected'
      and coalesce(
        (select max(e.created_at) from public.caregiver_status_events e where e.caregiver_id = c.id and e.to_status = 'rejected'),
        c.updated_at
      ) < now() - interval '6 months'
  )
  select 'caregiver-documents', d.storage_path, d.id, d.caregiver_id
  from public.caregiver_documents d join due on due.id = d.caregiver_id
  union all
  select 'caregiver-photos', due.photo_path, null, due.id
  from due where due.photo_path is not null;
$$;

-- Deletes the records once their files are gone. Only for caregivers retention_due_files lists.
create or replace function public.forget_documents(p_document_ids uuid[], p_photo_caregiver_ids uuid[])
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer;
  m integer;
begin
  delete from public.caregiver_documents d
  where d.id = any (p_document_ids)
    and d.id in (select f.document_id from public.retention_due_files() f where f.document_id is not null);
  get diagnostics n = row_count;
  update public.caregivers c set photo_path = null
  where c.id = any (p_photo_caregiver_ids)
    and c.id in (select f.caregiver_id from public.retention_due_files() f where f.document_id is null);
  get diagnostics m = row_count;
  return n + m;
end;
$$;

revoke execute on function public.retention_due_files() from public, anon, authenticated;
revoke execute on function public.forget_documents(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.retention_due_files() to service_role;
grant execute on function public.forget_documents(uuid[], uuid[]) to service_role;
