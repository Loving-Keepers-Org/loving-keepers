-- Booking form fields from the website handover document (section 13):
--   * the gender of the person receiving care, when relevant to the arrangement;
--   * how the family would like to be contacted about the request;
--   * the kinds of help needed (moving around, personal care, communication or behaviour,
--     specific training), so coordinators can match without reading every note;
--   * when the family accepted the confirmation (accuracy, review before assignment, not an
--     automatic booking, non-clinical care, Privacy Policy and Terms), stamped by the database.
-- create_booking_request takes the new values as optional arguments, so existing callers keep working.

alter table public.care_recipients
  add column gender text check (gender in ('female', 'male'));

alter table public.booking_requests
  add column contact_method text not null default 'phone'
    check (contact_method in ('phone', 'whatsapp', 'email')),
  add column care_needs text[] not null default '{}'
    check (care_needs <@ array['mobility', 'personal_care', 'communication', 'training']::text[]),
  add column terms_accepted_at timestamptz;

drop function public.create_booking_request(uuid, text, text, date, time, numeric, integer[], text, text);

create function public.create_booking_request(
  p_recipient_id uuid,
  p_service_code text,
  p_package_code text,
  p_start_date date,
  p_start_time time,
  p_hours numeric,
  p_weekdays integer[],
  p_duties text,
  p_notes text,
  p_contact_method text default null,
  p_care_needs text[] default null,
  p_terms_accepted boolean default false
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
  needs text[] := coalesce(p_care_needs, '{}');
  new_id uuid;
begin
  if me is null then
    raise exception 'Sign in to request care' using errcode = '42501';
  end if;
  -- Care is booked by the day, week or month. Hourly requests are refused unless the
  -- hourly_bookings setting is switched back on.
  if nullif(trim(coalesce(p_package_code, '')), '') is null
     and coalesce((private.setting_json('hourly_bookings') #>> '{}')::boolean, false) is not true then
    raise exception 'Choose daily, weekly or monthly care' using errcode = 'P0001', hint = 'package';
  end if;
  if p_contact_method is not null and p_contact_method not in ('phone', 'whatsapp', 'email') then
    raise exception 'Choose how we should contact you' using errcode = 'P0001', hint = 'contact_method';
  end if;
  if not needs <@ array['mobility', 'personal_care', 'communication', 'training']::text[] then
    raise exception 'Choose the help they need from the list' using errcode = 'P0001', hint = 'care_needs';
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
    schedule_rule, duties, notes, quoted_service_kobo, is_diaspora, contact_method, care_needs, terms_accepted_at
  ) values (
    r.family_profile_id, r.id, p_service_code, p_package_code, r.area_id, starts, ends, q.hours,
    case when pkg.kind in ('weekly', 'monthly')
      then jsonb_build_object('weekdays', to_jsonb(p_weekdays), 'start_time', to_char(p_start_time, 'HH24:MI'), 'hours_per_day', pkg.hours)
    end,
    left(coalesce(trim(p_duties), ''), 2000), left(coalesce(trim(p_notes), ''), 2000),
    q.service_kobo, coalesce(family_country, 'NG') <> 'NG',
    coalesce(p_contact_method, 'phone'),
    array(select distinct unnest(needs) order by 1),
    case when p_terms_accepted then now() end
  )
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.create_booking_request(uuid, text, text, date, time, numeric, integer[], text, text, text, text[], boolean) from public, anon;
grant execute on function public.create_booking_request(uuid, text, text, date, time, numeric, integer[], text, text, text, text[], boolean) to authenticated, service_role;
