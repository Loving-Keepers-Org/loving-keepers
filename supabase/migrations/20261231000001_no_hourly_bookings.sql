-- Care is booked by the day, week or month: the site no longer offers hourly bookings.
-- create_booking_request now refuses a request without a package unless the hourly_bookings
-- setting is true. Existing hourly requests and bookings are left as they are.

insert into public.settings (key, value, is_public, description)
values (
  'hourly_bookings', 'false', false,
  'When true, families can request care by the hour (a request without a package). Off: care is booked by the day, week or month.'
)
on conflict (key) do nothing;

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
  -- Care is booked by the day, week or month. Hourly requests are refused unless the
  -- hourly_bookings setting is switched back on.
  if nullif(trim(coalesce(p_package_code, '')), '') is null
     and coalesce((private.setting_json('hourly_bookings') #>> '{}')::boolean, false) is not true then
    raise exception 'Choose daily, weekly or monthly care' using errcode = 'P0001', hint = 'package';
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
