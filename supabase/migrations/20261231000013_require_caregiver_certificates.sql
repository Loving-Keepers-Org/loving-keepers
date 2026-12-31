-- A caregiver certificate and a Basic Life Support certificate are now required: an application
-- cannot be sent without both, and a coordinator must verify both before Checks can move on to
-- Interview. Caregivers already approved are not affected.

-- caregiver_application_missing: unchanged apart from the two certificates.
create or replace function public.caregiver_application_missing()
returns text[]
language plpgsql stable security definer
set search_path = ''
as $$
declare
  cg public.caregivers;
  p public.profiles;
  missing text[] := '{}';
begin
  select * into cg from public.caregivers where id = private.current_caregiver_id();
  if cg.id is null then
    raise exception 'Only caregivers have an application' using errcode = '42501';
  end if;
  select * into p from public.profiles where id = cg.profile_id;

  if coalesce(trim(p.full_name), '') = '' then missing := missing || 'full_name'::text; end if;
  if cg.date_of_birth is null then missing := missing || 'date_of_birth'::text; end if;
  if cg.home_area_id is null then missing := missing || 'home_area'::text; end if;
  if cardinality(cg.languages) = 0 then missing := missing || 'languages'::text; end if;
  if cg.years_experience is null then missing := missing || 'years_experience'::text; end if;
  if cardinality(cg.age_groups) = 0 then missing := missing || 'age_groups'::text; end if;
  if cg.photo_path is null then missing := missing || 'photo'::text; end if;
  if not exists (select 1 from public.caregiver_services s where s.caregiver_id = cg.id) then
    missing := missing || 'services'::text;
  end if;
  if not exists (select 1 from public.availability a where a.caregiver_id = cg.id) then
    missing := missing || 'availability'::text;
  end if;
  if not exists (
    select 1 from public.caregiver_documents d
    where d.caregiver_id = cg.id and d.type = 'id' and d.status in ('uploaded', 'verified')
  ) then
    missing := missing || 'id_document'::text;
  end if;
  if not exists (
    select 1 from public.caregiver_documents d
    where d.caregiver_id = cg.id and d.type = 'caregiver_certificate' and d.status in ('uploaded', 'verified')
  ) then
    missing := missing || 'caregiver_certificate'::text;
  end if;
  if not exists (
    select 1 from public.caregiver_documents d
    where d.caregiver_id = cg.id and d.type = 'bls_certificate' and d.status in ('uploaded', 'verified')
  ) then
    missing := missing || 'bls_certificate'::text;
  end if;
  if (select count(*) from public.caregiver_references r where r.caregiver_id = cg.id) < 2 then
    missing := missing || 'references'::text;
  end if;
  if not exists (
    select 1 from public.consents c
    where c.profile_id = cg.profile_id and c.subject = 'background_checks' and c.withdrawn_at is null
  ) then
    missing := missing || 'check_consent'::text;
  end if;
  return missing;
end;
$$;

-- caregiver_checklist: unchanged apart from the two certificates at the Checks stage.
create or replace function public.caregiver_checklist(p_caregiver_id uuid)
returns table (stage public.caregiver_status, item text, done boolean)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  return query
  select 'checks'::public.caregiver_status, 'id_document_verified', exists (
      select 1 from public.caregiver_documents d
      where d.caregiver_id = p_caregiver_id and d.type = 'id' and d.status = 'verified')
  union all select 'checks', 'caregiver_certificate_verified', exists (
      select 1 from public.caregiver_documents d
      where d.caregiver_id = p_caregiver_id and d.type = 'caregiver_certificate' and d.status = 'verified')
  union all select 'checks', 'bls_certificate_verified', exists (
      select 1 from public.caregiver_documents d
      where d.caregiver_id = p_caregiver_id and d.type = 'bls_certificate' and d.status = 'verified')
  union all select 'checks', 'id_check', private.latest_check_passed(p_caregiver_id, 'id')
  union all select 'checks', 'address_check', private.latest_check_passed(p_caregiver_id, 'address')
  union all select 'checks', 'reference_check', private.latest_check_passed(p_caregiver_id, 'reference')
  union all select 'interview', 'interview', private.latest_check_passed(p_caregiver_id, 'interview')
  union all select 'interview', 'practical', private.latest_check_passed(p_caregiver_id, 'practical')
  union all select 'interview', 'service_approved', exists (
      select 1 from public.caregiver_services s
      where s.caregiver_id = p_caregiver_id and s.status = 'approved');
end;
$$;
