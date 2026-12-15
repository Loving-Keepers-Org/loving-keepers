-- Helper functions and triggers.
-- Helpers live in the "private" schema, which the API does not expose, so they can be
-- used inside access rules without becoming callable endpoints.

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Who is asking
-- ---------------------------------------------------------------------------

-- True when the request comes from a signed-in or anonymous end user through the API.
-- False for the service role (server code, webhooks, cron) and for direct database sessions.
create or replace function private.is_end_user_request()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(auth.role(), '') in ('authenticated', 'anon');
$$;

create or replace function private.current_profile_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.user_id = auth.uid() and p.status = 'active';
$$;

create or replace function private.current_user_role()
returns public.user_role
language sql stable security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.user_id = auth.uid() and p.status = 'active';
$$;

-- Staff must have passed two-step sign-in (aal2) for staff rights to apply.
create or replace function private.has_aal2()
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create or replace function private.is_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.current_user_role() in ('coordinator', 'admin'), false) and private.has_aal2();
$$;

create or replace function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'admin', false) and private.has_aal2();
$$;

-- Staff, or a trusted server-side caller (service role, migrations, cron).
create or replace function private.is_privileged()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not private.is_end_user_request() or private.is_staff();
$$;

create or replace function private.current_caregiver_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select c.id from public.caregivers c where c.profile_id = private.current_profile_id();
$$;

-- ---------------------------------------------------------------------------
-- Relationships used by the access rules
-- ---------------------------------------------------------------------------

-- Booking statuses in which the caregiver may see the exact address and family phone:
-- paid (webhook-verified) and not yet finished.
create or replace function private.is_live_booking_status(s public.booking_status)
returns boolean
language sql immutable
set search_path = ''
as $$
  select s in ('confirmed', 'in_progress', 'review_window', 'issue_raised');
$$;

create or replace function private.owns_recipient(recipient_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.care_recipients r
    where r.id = recipient_id and r.family_profile_id = private.current_profile_id()
  );
$$;

create or replace function private.caregiver_assigned_to_recipient(recipient_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.care_recipient_id = recipient_id
      and b.caregiver_id = private.current_caregiver_id()
      and private.is_live_booking_status(b.status)
  );
$$;

create or replace function private.contact_can_view(recipient_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.authorised_contacts a
    where a.care_recipient_id = recipient_id
      and a.contact_profile_id = private.current_profile_id()
      and a.can_view_updates and a.revoked_at is null
  );
$$;

create or replace function private.contact_can_manage(recipient_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.authorised_contacts a
    where a.care_recipient_id = recipient_id
      and a.contact_profile_id = private.current_profile_id()
      and a.can_manage_bookings and a.revoked_at is null
  );
$$;

-- Family and caregiver may see each other's profile (full name, phone) only once a booking is paid.
create or replace function private.profile_linked_by_live_booking(target_profile_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    join public.caregivers c on c.id = b.caregiver_id
    where private.is_live_booking_status(b.status)
      and (
        (b.family_profile_id = private.current_profile_id() and c.profile_id = target_profile_id)
        or (c.profile_id = private.current_profile_id() and b.family_profile_id = target_profile_id)
      )
  );
$$;

create or replace function private.family_has_live_booking_with(target_caregiver_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.caregiver_id = target_caregiver_id
      and b.family_profile_id = private.current_profile_id()
      and private.is_live_booking_status(b.status)
  );
$$;

create or replace function private.caregiver_offered_request(target_request_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    join public.offers o on o.booking_id = b.id
    where b.request_id = target_request_id
      and o.caregiver_id = private.current_caregiver_id()
  );
$$;

create or replace function private.booking_visible_to_family_side(target_booking_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.id = target_booking_id
      and (b.family_profile_id = private.current_profile_id() or private.contact_can_manage(b.care_recipient_id))
  );
$$;

create or replace function private.booking_assigned_to_me(target_booking_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.id = target_booking_id and b.caregiver_id = private.current_caregiver_id()
  );
$$;

create or replace function private.contact_can_view_booking(target_booking_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.id = target_booking_id and private.contact_can_view(b.care_recipient_id)
  );
$$;

grant execute on all functions in schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- updated_at on every table
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- New sign-ups: create the profile (and caregiver record) from auth.users.
-- Only family and caregiver can be chosen at sign-up; staff roles are granted by an admin.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  new_profile_id uuid;
begin
  insert into public.profiles (user_id, role, full_name, phone, email, country)
  values (
    new.id,
    case when requested_role = 'caregiver' then 'caregiver'::public.user_role else 'family'::public.user_role end,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', new.phone),
    new.email,
    coalesce(upper(new.raw_user_meta_data ->> 'country'), 'NG')
  )
  returning id into new_profile_id;

  if requested_role = 'caregiver' then
    insert into public.caregivers (profile_id) values (new_profile_id);
  end if;

  -- Link Family Care Circle invitations sent to this email before the person signed up.
  if new.email is not null then
    update public.authorised_contacts
       set contact_profile_id = new_profile_id
     where contact_profile_id is null and lower(invite_email) = lower(new.email);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Column guards: end users may edit their own rows, but never the fields that
-- carry trust (roles, statuses, approvals, money, agreement, bank details).
-- ---------------------------------------------------------------------------
create or replace function private.guard_profiles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'profiles.user_id cannot change' using errcode = '42501';
  end if;
  if new.role is distinct from old.role and not (not private.is_end_user_request() or private.is_admin()) then
    raise exception 'only an admin can change a role' using errcode = '42501';
  end if;
  if not private.is_privileged() and (
       new.status is distinct from old.status
    or new.phone_verified is distinct from old.phone_verified
    or new.email is distinct from old.email
    or new.phone is distinct from old.phone
  ) then
    raise exception 'this profile field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_profiles before update on public.profiles
  for each row execute function private.guard_profiles();

create or replace function private.guard_caregivers()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.profile_id is distinct from old.profile_id then
    raise exception 'caregivers.profile_id cannot change' using errcode = '42501';
  end if;
  if not private.is_privileged() and (
       new.status is distinct from old.status
    or new.reliability_strikes is distinct from old.reliability_strikes
    or new.agreement_version is distinct from old.agreement_version
    or new.agreement_accepted_at is distinct from old.agreement_accepted_at
    or new.paystack_subaccount_code is distinct from old.paystack_subaccount_code
    or new.bank_name is distinct from old.bank_name
    or new.account_last4 is distinct from old.account_last4
  ) then
    raise exception 'this caregiver field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_caregivers before update on public.caregivers
  for each row execute function private.guard_caregivers();

-- Consent time is always the database clock; the owner of a recipient never changes.
create or replace function private.care_recipients_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.family_profile_id is distinct from old.family_profile_id then
    raise exception 'care_recipients.family_profile_id cannot change' using errcode = '42501';
  end if;
  if not private.is_privileged() then
    if tg_op = 'INSERT' then
      new.consent_recorded_at := case when new.consent_by is not null then now() end;
    elsif new.consent_by is distinct from old.consent_by
       or new.consent_basis is distinct from old.consent_basis
       or new.consent_wording_version is distinct from old.consent_wording_version then
      new.consent_recorded_at := case when new.consent_by is not null then now() end;
    else
      new.consent_recorded_at := old.consent_recorded_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger care_recipients_before_write before insert or update on public.care_recipients
  for each row execute function private.care_recipients_before_write();

-- Passport: every saved change is a new version, stamped with who made it.
create or replace function private.support_passports_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    if new.care_recipient_id is distinct from old.care_recipient_id then
      raise exception 'support_passports.care_recipient_id cannot change' using errcode = '42501';
    end if;
    new.version := old.version + 1;
  end if;
  new.updated_by := coalesce(private.current_profile_id(), new.updated_by);
  return new;
end;
$$;

create trigger support_passports_before_write before insert or update on public.support_passports
  for each row execute function private.support_passports_before_write();

-- ---------------------------------------------------------------------------
-- Audit log: every change by staff or by the system to people, money and settings.
-- Rows are append-only; nobody can edit or delete them through the API.
-- ---------------------------------------------------------------------------
create or replace function private.audit_row()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  row_before jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  row_after  jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if not private.is_privileged() then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and (row_before - 'updated_at') = (row_after - 'updated_at') then
    return new;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    private.current_profile_id(),
    lower(tg_op),
    tg_table_name,
    coalesce((row_after ->> 'id')::uuid, (row_before ->> 'id')::uuid),
    row_before,
    row_after
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    -- people
    'profiles', 'caregivers', 'caregiver_services', 'caregiver_documents', 'caregiver_checks',
    'caregiver_strikes', 'authorised_contacts', 'family_blocks',
    -- money
    'bookings', 'payments', 'refunds', 'payouts', 'care_circle_subscriptions', 'issues',
    -- settings
    'settings', 'services', 'packages', 'service_areas'
  ]
  loop
    execute format(
      'create trigger audit_row after insert or update or delete on public.%I for each row execute function private.audit_row()', t
    );
  end loop;
end $$;
