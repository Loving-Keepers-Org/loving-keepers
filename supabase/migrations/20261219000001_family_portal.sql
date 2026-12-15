-- Build step 5: family portal.
-- Care recipients and the passport are written by families through row level security. Anything
-- that carries trust goes through the functions below: consent records, inviting care circle
-- members, and booking requests, whose prices are always calculated here, never in the browser.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.setting_num(p_key text)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select (s.value #>> '{}')::numeric from public.settings s where s.key = p_key;
$$;

create or replace function private.setting_json(p_key text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select s.value from public.settings s where s.key = p_key;
$$;

-- Basis points of an amount in kobo, rounded half up, integers only (same as applyBps in the app).
create or replace function private.apply_bps(p_kobo bigint, p_bps integer)
returns bigint
language sql immutable
set search_path = ''
as $$
  select (p_kobo * p_bps + 5000) / 10000;
$$;

-- ---------------------------------------------------------------------------
-- Consent fields on a recipient change only through record_care_consent(), which also writes
-- the consents record. The consent time is always the database clock.
-- ---------------------------------------------------------------------------
create or replace function private.care_recipients_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.family_profile_id is distinct from old.family_profile_id then
    raise exception 'care_recipients.family_profile_id cannot change' using errcode = '42501';
  end if;
  if private.is_privileged() then
    return new;
  end if;
  if private.in_trusted_rpc() then
    new.consent_recorded_at := case when new.consent_by is not null then now() end;
    return new;
  end if;
  -- Ordinary edits by the family keep the consent exactly as recorded.
  if tg_op = 'INSERT' then
    new.consent_basis := null;
    new.consent_by := null;
    new.consent_wording_version := null;
    new.consent_recorded_at := null;
  else
    new.consent_basis := old.consent_basis;
    new.consent_by := old.consent_by;
    new.consent_wording_version := old.consent_wording_version;
    new.consent_recorded_at := old.consent_recorded_at;
  end if;
  return new;
end;
$$;

create or replace function public.record_care_consent(p_recipient_id uuid, p_basis public.consent_basis, p_consent_by text)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.care_recipients;
  wording text := (select s.value #>> '{}' from public.settings s where s.key = 'consent_wording_version');
  recorded timestamptz;
begin
  select * into r from public.care_recipients where id = p_recipient_id;
  if r.id is null or r.family_profile_id is distinct from private.current_profile_id() then
    raise exception 'Not your care recipient' using errcode = '42501';
  end if;
  if coalesce(trim(p_consent_by), '') = '' then
    raise exception 'Say who gave consent' using errcode = 'P0001', hint = 'consent_by';
  end if;
  if r.age_band in ('infant', 'child', 'teen') and p_basis = 'recipient_consent' then
    raise exception 'A parent, guardian or person with legal authority consents for a child'
      using errcode = 'P0001', hint = 'basis';
  end if;

  perform set_config('lk.trusted_rpc', 'on', true);
  update public.care_recipients
     set consent_basis = p_basis, consent_by = trim(p_consent_by), consent_wording_version = wording
   where id = r.id
  returning consent_recorded_at into recorded;
  perform set_config('lk.trusted_rpc', '', true);

  insert into public.consents (profile_id, subject, subject_id, wording_version, given_at)
  values (r.family_profile_id, 'recipient_care', r.id, wording, recorded);
  return recorded;
end;
$$;

-- ---------------------------------------------------------------------------
-- Family Care Circle
-- ---------------------------------------------------------------------------
-- Invites someone to see visit updates for one recipient. If they already have an account they are
-- linked now; otherwise when they sign up with that email. The function never says which.
create or replace function public.invite_care_contact(
  p_recipient_id uuid, p_email text, p_phone text, p_can_manage boolean
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.current_profile_id();
  r public.care_recipients;
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  existing uuid;
  new_id uuid;
  wording text := (select s.value #>> '{}' from public.settings s where s.key = 'consent_wording_version');
begin
  select * into r from public.care_recipients where id = p_recipient_id;
  if r.id is null or r.family_profile_id is distinct from me or r.archived_at is not null then
    raise exception 'Not your care recipient' using errcode = '42501';
  end if;
  if r.consent_recorded_at is null then
    raise exception 'Record consent before adding contacts' using errcode = 'P0001', hint = 'consent';
  end if;
  if v_email is null and v_phone is null then
    raise exception 'Give an email or phone number' using errcode = 'P0001', hint = 'email';
  end if;
  if v_email is not null then
    select p.id into existing from public.profiles p where lower(p.email) = v_email and p.status = 'active';
  end if;
  if existing = me then
    raise exception 'You are already the account holder' using errcode = 'P0001', hint = 'self';
  end if;
  if exists (
    select 1 from public.authorised_contacts a
    where a.care_recipient_id = r.id and a.revoked_at is null
      and ((existing is not null and a.contact_profile_id = existing)
        or (v_email is not null and lower(a.invite_email) = v_email)
        or (v_phone is not null and a.invite_phone = v_phone))
  ) then
    raise exception 'This person is already in the care circle' using errcode = 'P0001', hint = 'duplicate';
  end if;
  if (select count(*) from public.authorised_contacts a where a.care_recipient_id = r.id and a.revoked_at is null) >= 10 then
    raise exception 'A care circle can have up to 10 people' using errcode = 'P0001', hint = 'limit';
  end if;

  -- A removed contact who is invited again gets their old row back.
  perform set_config('lk.trusted_rpc', 'on', true);
  update public.authorised_contacts a
     set revoked_at = null, accepted_at = null, can_view_updates = true, can_manage_bookings = coalesce(p_can_manage, false),
         invite_email = coalesce(v_email, a.invite_email), invite_phone = coalesce(v_phone, a.invite_phone)
   where a.care_recipient_id = r.id and existing is not null and a.contact_profile_id = existing
  returning a.id into new_id;
  perform set_config('lk.trusted_rpc', '', true);

  if new_id is null then
    insert into public.authorised_contacts
      (family_profile_id, care_recipient_id, contact_profile_id, invite_email, invite_phone, can_view_updates, can_manage_bookings)
    values (me, r.id, existing, v_email, v_phone, true, coalesce(p_can_manage, false))
    returning id into new_id;
  end if;

  insert into public.consents (profile_id, subject, subject_id, wording_version)
  values (me, 'authorised_contact_sharing', new_id, wording);
  return new_id;
end;
$$;

-- What a care circle member sees about the circles they are in. They never read the recipient's
-- record itself (no address, health notes or passport), only the name and who invited them.
create or replace function public.my_care_circles()
returns table (
  id uuid, recipient_name text, family_name text, can_manage_bookings boolean, accepted_at timestamptz, invited_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select a.id, r.name, f.full_name, a.can_manage_bookings, a.accepted_at, a.created_at
  from public.authorised_contacts a
  join public.care_recipients r on r.id = a.care_recipient_id and r.archived_at is null
  join public.profiles f on f.id = a.family_profile_id
  where a.contact_profile_id = private.current_profile_id() and a.revoked_at is null
  order by a.created_at;
$$;

create or replace function public.accept_care_circle(p_contact_id uuid)
returns timestamptz
language plpgsql security definer
set search_path = ''
as $$
declare
  accepted timestamptz;
begin
  perform set_config('lk.trusted_rpc', 'on', true);
  update public.authorised_contacts
     set accepted_at = coalesce(accepted_at, now())
   where id = p_contact_id and contact_profile_id = private.current_profile_id() and revoked_at is null
  returning accepted_at into accepted;
  perform set_config('lk.trusted_rpc', '', true);
  if accepted is null then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  return accepted;
end;
$$;

-- A member can leave a circle at any time.
create or replace function public.leave_care_circle(p_contact_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.authorised_contacts
     set revoked_at = now()
   where id = p_contact_id and contact_profile_id = private.current_profile_id() and revoked_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quotes and booking requests
-- ---------------------------------------------------------------------------
-- The one place a booking request's price is worked out. Used for the live quote while the family
-- fills in the form, and again inside create_booking_request so the stored price is the server's.
create or replace function public.quote_request(
  p_service_code text,
  p_package_code text,
  p_hours numeric,
  p_weekdays integer[] default null,
  p_international boolean default null
)
returns table (
  service_kobo bigint,
  fee_bps integer,
  fee_kobo bigint,
  total_kobo bigint,
  hours numeric,
  min_hours numeric,
  international boolean,
  assessment_fee_kobo bigint,
  transport_at_cost boolean,
  needs_review boolean
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  svc public.services;
  pkg public.packages;
  intl boolean;
  fees jsonb := private.setting_json('family_fee_bps');
  base_min numeric := coalesce(private.setting_num('min_hours'), 0);
  amount bigint;
  total_hours numeric;
  day_count integer;
begin
  if private.current_profile_id() is null then
    raise exception 'Sign in to get a quote' using errcode = '42501';
  end if;
  select * into svc from public.services s where s.code = p_service_code and s.active;
  if svc.id is null then
    raise exception 'Choose a service' using errcode = 'P0001', hint = 'service';
  end if;
  intl := coalesce(p_international,
    (select p.country <> 'NG' from public.profiles p where p.id = private.current_profile_id()), false);
  min_hours := greatest(svc.min_hours, base_min);

  if p_package_code is null then
    if p_hours is null or p_hours <> trunc(p_hours) or p_hours < min_hours or p_hours > 24 then
      raise exception 'Bookings are % to 24 whole hours', min_hours using errcode = 'P0001', hint = 'hours';
    end if;
    total_hours := p_hours;
    amount := svc.hourly_rate_kobo * p_hours::bigint;
    needs_review := svc.needs_review;
  else
    select * into pkg from public.packages k where k.code = p_package_code and k.active;
    if pkg.id is null or (pkg.service_code is not null and pkg.service_code <> svc.code) then
      raise exception 'Choose a package' using errcode = 'P0001', hint = 'package';
    end if;
    if pkg.kind = 'shift' then
      total_hours := pkg.hours;
    else
      day_count := coalesce(array_length(p_weekdays, 1), 0);
      if day_count <> pkg.days
         or exists (select 1 from unnest(p_weekdays) d where d < 0 or d > 6)
         or (select count(distinct d) from unnest(p_weekdays) d) <> day_count then
        raise exception 'Choose % days of the week', pkg.days using errcode = 'P0001', hint = 'weekdays';
      end if;
      total_hours := pkg.hours * pkg.days * case when pkg.kind = 'weekly' then 1 else 52.0 / 12 end;
    end if;
    amount := pkg.price_kobo;
    if pkg.special_needs_uplift and svc.code = 'special_needs_companion' then
      amount := amount + private.apply_bps(pkg.price_kobo, coalesce(private.setting_num('special_needs_package_uplift_bps'), 0)::integer);
    end if;
    needs_review := svc.needs_review or pkg.needs_review;
  end if;

  service_kobo := amount;
  hours := round(total_hours, 2);
  international := intl;
  fee_bps := coalesce((fees ->> case when intl then 'international' else 'local' end)::integer, 0);
  fee_kobo := private.apply_bps(amount, fee_bps);
  total_kobo := amount + fee_kobo;
  transport_at_cost := svc.transport_at_cost;
  -- Charged once for bookings from abroad and special-needs care, and taken off the first booking.
  assessment_fee_kobo := case
    when (intl or svc.code = 'special_needs_companion')
     and not exists (
       select 1 from public.bookings b
       where b.family_profile_id = private.current_profile_id() and b.assessment_fee_kobo > 0
     )
    then coalesce(private.setting_num('care_assessment_fee_kobo'), 0)::bigint
    else 0
  end;
  return next;
end;
$$;

create or replace function public.create_booking_request(
  p_recipient_id uuid,
  p_service_code text,
  p_package_code text,
  p_start_date date,
  p_start_time time,
  p_hours numeric,
  p_weekdays integer[],
  p_duties text,
  p_notes text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.current_profile_id();
  r public.care_recipients;
  pkg public.packages;
  q record;
  starts timestamptz;
  ends timestamptz;
  lead_hours numeric := coalesce(private.setting_num('min_lead_time_hours'), 24);
  family_country text;
  new_id uuid;
begin
  if me is null then
    raise exception 'Sign in to request care' using errcode = '42501';
  end if;
  select * into r from public.care_recipients where id = p_recipient_id;
  if r.id is null or r.archived_at is not null
     or not (r.family_profile_id = me or private.contact_can_manage(r.id)) then
    raise exception 'Choose who the care is for' using errcode = '42501';
  end if;
  if r.consent_recorded_at is null then
    raise exception 'Record consent for % first', r.name using errcode = 'P0001', hint = 'consent';
  end if;
  if r.area_id is null or not exists (select 1 from public.service_areas a where a.id = r.area_id and a.active) then
    raise exception 'We do not cover this area yet' using errcode = 'P0001', hint = 'area';
  end if;
  if coalesce(trim(r.address), '') = '' or coalesce(trim(r.emergency_contact_phone), '') = '' then
    raise exception 'Add the address and an emergency contact first' using errcode = 'P0001', hint = 'recipient';
  end if;
  if p_service_code = 'special_needs_companion' and not exists (
    select 1 from public.support_passports sp
    where sp.care_recipient_id = r.id and (trim(sp.communication) <> '' or trim(sp.routines) <> '')
  ) then
    raise exception 'Fill in the Special Needs Support Passport first' using errcode = 'P0001', hint = 'passport';
  end if;
  if (select count(*) from public.booking_requests b
      where b.family_profile_id = r.family_profile_id and b.status in ('requested', 'shortlisted')) >= 10 then
    raise exception 'You have 10 open requests. Wait for a coordinator or cancel one first'
      using errcode = 'P0001', hint = 'limit';
  end if;

  select * into q from public.quote_request(p_service_code, p_package_code, p_hours, p_weekdays, null);

  starts := (p_start_date + p_start_time) at time zone 'Africa/Lagos';
  if starts < now() + make_interval(hours => lead_hours::integer) then
    raise exception 'Care can start at least % hours from now', lead_hours using errcode = 'P0001', hint = 'start';
  end if;
  if starts > now() + interval '180 days' then
    raise exception 'Choose a start within the next 6 months' using errcode = 'P0001', hint = 'start';
  end if;

  if p_package_code is not null then
    select * into pkg from public.packages k where k.code = p_package_code;
  end if;
  ends := case
    when pkg.id is null then starts + make_interval(hours => q.hours::integer)
    when pkg.kind = 'shift' then starts + make_interval(mins => (pkg.hours * 60)::integer)
    when pkg.kind = 'weekly' then starts + interval '7 days'
    else starts + interval '1 month'
  end;

  select p.country into family_country from public.profiles p where p.id = r.family_profile_id;

  insert into public.booking_requests (
    family_profile_id, care_recipient_id, service_code, package_code, area_id, start_at, end_at, hours,
    schedule_rule, duties, notes, quoted_service_kobo, is_diaspora
  ) values (
    r.family_profile_id, r.id, p_service_code, p_package_code, r.area_id, starts, ends, q.hours,
    case when pkg.kind in ('weekly', 'monthly')
      then jsonb_build_object('weekdays', to_jsonb(p_weekdays), 'start_time', to_char(p_start_time, 'HH24:MI'), 'hours_per_day', pkg.hours)
    end,
    left(coalesce(trim(p_duties), ''), 2000), left(coalesce(trim(p_notes), ''), 2000),
    q.service_kobo, coalesce(family_country, 'NG') <> 'NG'
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- Families (or a contact allowed to manage bookings) can cancel a request until a caregiver is booked.
create or replace function public.cancel_booking_request(p_request_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests;
begin
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null
     or not (req.family_profile_id = private.current_profile_id() or private.contact_can_manage(req.care_recipient_id)) then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if req.status not in ('requested', 'shortlisted') then
    raise exception 'This request can no longer be cancelled here' using errcode = 'P0001', hint = 'status';
  end if;
  update public.booking_requests set status = 'cancelled' where id = req.id;
end;
$$;

-- Only signed-in people call these; anon never.
revoke execute on function public.record_care_consent(uuid, public.consent_basis, text) from public, anon;
revoke execute on function public.invite_care_contact(uuid, text, text, boolean) from public, anon;
revoke execute on function public.my_care_circles() from public, anon;
revoke execute on function public.accept_care_circle(uuid) from public, anon;
revoke execute on function public.leave_care_circle(uuid) from public, anon;
revoke execute on function public.quote_request(text, text, numeric, integer[], boolean) from public, anon;
revoke execute on function public.create_booking_request(uuid, text, text, date, time, numeric, integer[], text, text) from public, anon;
revoke execute on function public.cancel_booking_request(uuid) from public, anon;
grant execute on function public.record_care_consent(uuid, public.consent_basis, text) to authenticated;
grant execute on function public.invite_care_contact(uuid, text, text, boolean) to authenticated;
grant execute on function public.my_care_circles() to authenticated;
grant execute on function public.accept_care_circle(uuid) to authenticated;
grant execute on function public.leave_care_circle(uuid) to authenticated;
grant execute on function public.quote_request(text, text, numeric, integer[], boolean) to authenticated;
grant execute on function public.create_booking_request(uuid, text, text, date, time, numeric, integer[], text, text) to authenticated;
grant execute on function public.cancel_booking_request(uuid) to authenticated;

-- Care circle rows are created only by invite_care_contact(). The family may change permissions or
-- remove someone, but never who the row points at or whether it was accepted.
drop policy "family adds circle members with consent" on public.authorised_contacts;

create or replace function private.guard_authorised_contacts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_privileged() or private.in_trusted_rpc() then
    return new;
  end if;
  -- Sign-up links an email invitation to the new account with that same email.
  if old.contact_profile_id is null and new.contact_profile_id is not null
     and new.invite_email is not distinct from old.invite_email
     and lower(old.invite_email) = (select lower(p.email) from public.profiles p where p.id = new.contact_profile_id)
     and (new.family_profile_id, new.care_recipient_id, new.accepted_at, new.invite_phone)
         is not distinct from (old.family_profile_id, old.care_recipient_id, old.accepted_at, old.invite_phone) then
    return new;
  end if;
  if new.family_profile_id is distinct from old.family_profile_id
     or new.care_recipient_id is distinct from old.care_recipient_id
     or new.contact_profile_id is distinct from old.contact_profile_id
     or new.invite_email is distinct from old.invite_email
     or new.invite_phone is distinct from old.invite_phone
     or new.accepted_at is distinct from old.accepted_at then
    raise exception 'Only permissions and removal can change on a care circle member' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_authorised_contacts before update on public.authorised_contacts
  for each row execute function private.guard_authorised_contacts();
