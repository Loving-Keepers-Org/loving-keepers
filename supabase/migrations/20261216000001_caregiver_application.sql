-- Caregiver application (build step 3).
-- Submitting the application and accepting the Independent Service Provider Agreement go through
-- functions that check the rules and stamp the time with the database clock. Everything else in
-- the wizard is ordinary row edits covered by the access rules in 20261213000003_rls.sql.

alter table public.caregivers add column application_submitted_at timestamptz;

-- The portal needs these versions and limits; none of them is sensitive.
update public.settings set is_public = true
 where key in ('agreement_version', 'consent_wording_version', 'document_max_bytes');

-- Trusted functions below set lk.trusted_rpc for the length of their own transaction so the
-- column guard lets them through. Clients cannot call set_config through the API.
create or replace function private.in_trusted_rpc()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(current_setting('lk.trusted_rpc', true), '') = 'on';
$$;

create or replace function private.guard_caregivers()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.profile_id is distinct from old.profile_id then
    raise exception 'caregivers.profile_id cannot change' using errcode = '42501';
  end if;
  if not (private.is_privileged() or private.in_trusted_rpc()) and (
       new.status is distinct from old.status
    or new.reliability_strikes is distinct from old.reliability_strikes
    or new.agreement_version is distinct from old.agreement_version
    or new.agreement_accepted_at is distinct from old.agreement_accepted_at
    or new.application_submitted_at is distinct from old.application_submitted_at
    or new.paystack_subaccount_code is distinct from old.paystack_subaccount_code
    or new.bank_name is distinct from old.bank_name
    or new.account_last4 is distinct from old.account_last4
  ) then
    raise exception 'this caregiver field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- What is still missing from the signed-in caregiver's application (empty when complete).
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

-- Sends the application to the coordinators. Refuses until nothing is missing.
create or replace function public.submit_caregiver_application()
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  missing text[] := public.caregiver_application_missing();
  submitted timestamptz;
begin
  if cardinality(missing) > 0 then
    raise exception 'Your application is not complete yet: %', array_to_string(missing, ', ')
      using errcode = 'P0001', hint = 'missing';
  end if;

  perform set_config('lk.trusted_rpc', 'on', true);
  update public.caregivers
     set application_submitted_at = coalesce(application_submitted_at, now())
   where id = private.current_caregiver_id()
  returning application_submitted_at into submitted;
  perform set_config('lk.trusted_rpc', '', true);
  return submitted;
end;
$$;

-- Accepts the current agreement version. Only approved caregivers; time from the database clock.
create or replace function public.accept_provider_agreement(p_version text)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  cg public.caregivers;
  current_version text := (select s.value #>> '{}' from public.settings s where s.key = 'agreement_version');
  accepted timestamptz := now();
begin
  select * into cg from public.caregivers where id = private.current_caregiver_id();
  if cg.id is null then
    raise exception 'Only caregivers can accept the agreement' using errcode = '42501';
  end if;
  if cg.status <> 'approved' then
    raise exception 'You can accept the agreement once a coordinator has approved you' using errcode = 'P0001';
  end if;
  if p_version is distinct from current_version then
    raise exception 'This agreement has been updated. Reload the page to read the current version.' using errcode = 'P0001';
  end if;

  perform set_config('lk.trusted_rpc', 'on', true);
  update public.caregivers
     set agreement_version = p_version, agreement_accepted_at = accepted
   where id = cg.id;
  perform set_config('lk.trusted_rpc', '', true);

  insert into public.consents (profile_id, subject, subject_id, wording_version, given_at)
  values (cg.profile_id, 'provider_agreement', cg.id, p_version, accepted);
  return accepted;
end;
$$;

revoke execute on function public.caregiver_application_missing() from public, anon;
revoke execute on function public.submit_caregiver_application() from public, anon;
revoke execute on function public.accept_provider_agreement(text) from public, anon;
grant execute on function public.caregiver_application_missing() to authenticated;
grant execute on function public.submit_caregiver_application() to authenticated;
grant execute on function public.accept_provider_agreement(text) to authenticated;
grant execute on function private.in_trusted_rpc() to anon, authenticated, service_role;
