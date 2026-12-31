-- Care packages: monthly plans that combine services, done by one caregiver, as set by the business
-- on 31 December 2026. Each is 20 days a month (5 a week), 8 hours a day.
--
-- * Home Support: personal care and domestic help, ₦290,000 a month.
-- * New Baby Bundle: mother and baby support and domestic help, ₦340,000.
-- * Special-needs Family Support: special-needs care and domestic help, ₦400,000.
-- * Parent Care Plan, for families abroad: elderly care, one hospital or appointment accompaniment a
--   month, the Family Care Circle and a named coordinator, ₦350,000.
--
-- A care package is a service with a list of the services it includes (services.components). A
-- caregiver is matched only if approved for every one of them. Caregivers apply for the single
-- services, never for a package. Special-needs rules (the Support Passport and the care assessment)
-- apply to any package that includes special-needs care.
--
-- Commission: 15% of the monthly price, as for other monthly plans. The Parent Care Plan keeps
-- 35.86%, so the caregiver is paid about ₦224,500 and the rest covers the coordinator, the circle
-- and the accompaniment arrangements. Admins can change every price and commission.

alter table public.services add column components text[]
  constraint services_components_check check (components is null or cardinality(components) >= 2);

comment on column public.services.components is
  'A care package: the services it includes. A caregiver must be approved for each. Null for a single service.';

-- The services a service stands for: itself, or the services a care package includes.
create function private.service_parts(p_service_code text)
returns text[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select s.components from public.services s where s.code = p_service_code), array[p_service_code])
$$;

create function private.service_includes(p_service_code text, p_part text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_part = any (private.service_parts(p_service_code))
$$;

revoke execute on function private.service_parts(text) from public, anon, authenticated;
revoke execute on function private.service_includes(text, text) from public, anon, authenticated;

-- The packages. Each needs a coordinator's review when any service in it does; the Parent Care Plan
-- always does, since its named coordinator plans the month with the family. The hourly rate is
-- not used (care is booked by the month) but is required: it is the monthly price over about
-- 173 hours, rounded to ₦100.
insert into public.services (code, name, description, components, hourly_rate_kobo, min_hours, needs_review, transport_at_cost, sort_order)
select v.code, v.name, v.description, v.components,
       round(v.price / (8 * 5 * 52 / 12.0) / 10000) * 10000, 8,
       v.code = 'parent_care_plan' or exists (select 1 from public.services s where s.code = any (v.components) and s.needs_review),
       false, v.ord
from (values
  ('home_support', 'Home Support',
   'One caregiver for personal care and help around the home, 5 days a week.',
   array['personal_care', 'domestic_help'], 29000000, 20),
  ('new_baby_bundle', 'New Baby Bundle',
   'One caregiver for mother and baby support and help around the home, 5 days a week.',
   array['postpartum', 'domestic_help'], 34000000, 21),
  ('special_needs_family', 'Special-needs Family Support',
   'One caregiver for special-needs care and help around the home, 5 days a week.',
   array['special_needs_companion', 'domestic_help'], 40000000, 22),
  ('parent_care_plan', 'Parent Care Plan',
   'Monthly care for a parent in Nigeria while you live abroad, with a named coordinator, hospital accompaniment and family updates.',
   array['companionship', 'appointment_accompaniment'], 35000000, 23)
) as v(code, name, description, components, price, ord)
on conflict (code) do nothing;

insert into public.packages (code, name, service_code, kind, hours, days, price_kobo, commission_bps, special_needs_uplift, needs_review, sort_order)
values
  ('home_support_monthly',         '20 days a month, 8 hours a day', 'home_support',         'monthly', 8, 5, 29000000, 1500, false, false, 201),
  ('new_baby_bundle_monthly',      '20 days a month, 8 hours a day', 'new_baby_bundle',      'monthly', 8, 5, 34000000, 1500, false, false, 211),
  ('special_needs_family_monthly', '20 days a month, 8 hours a day', 'special_needs_family', 'monthly', 8, 5, 40000000, 1500, false, false, 221),
  ('parent_care_plan_monthly',     '20 days a month, 8 hours a day', 'parent_care_plan',     'monthly', 8, 5, 35000000, 3586, false, false, 231)
on conflict (code) do nothing;

-- match_rows: unchanged apart from the care-package check.
create or replace function private.match_rows(p_request_id uuid)
returns table (
  caregiver_id uuid, distance_km numeric, rating numeric, review_count integer, completed_count integer,
  score numeric, reasons jsonb
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  req public.booking_requests;
  rec public.care_recipients;
  lat double precision;
  lng double precision;
  w jsonb := coalesce(private.setting_json('match_weights'),
    '{"experience": 20, "distance": 20, "rating": 20, "completed": 15, "language": 15, "history": 10}');
  buffer interval := make_interval(mins => coalesce(private.setting_num('travel_buffer_minutes'), 60)::integer);
  c record;
  dist numeric;
  avg_rating numeric;
  n_reviews integer;
  n_done integer;
  n_family integer;
  spoken text[];
  pts numeric;
  total numeric;
  why jsonb;
begin
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null then
    return;
  end if;
  select * into rec from public.care_recipients where id = req.care_recipient_id;
  select coalesce(rec.lat, a.centre_lat), coalesce(rec.lng, a.centre_lng) into lat, lng
  from public.service_areas a where a.id = coalesce(rec.area_id, req.area_id);

  for c in
    select cg.id, cg.travel_radius_km, cg.years_experience, cg.languages,
           coalesce(cg.home_lat, ha.centre_lat) as home_lat, coalesce(cg.home_lng, ha.centre_lng) as home_lng
    from public.caregivers cg
    left join public.service_areas ha on ha.id = cg.home_area_id
    where cg.status = 'approved'
      -- Approved for the service, or for every service a care package includes.
      and not exists (select 1 from unnest(private.service_parts(req.service_code)) part
                      where not exists (select 1 from public.caregiver_services cs
                                        where cs.caregiver_id = cg.id and cs.service_code = part and cs.status = 'approved'))
      and rec.age_band = any (cg.age_groups)
      and not exists (select 1 from public.family_blocks fb
                      where fb.family_profile_id = req.family_profile_id and fb.caregiver_id = cg.id)
      -- In split_at_payment mode the caregiver's share is paid straight to their Paystack subaccount,
      -- so only caregivers with one can be matched.
      and (coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment') <> 'split_at_payment'
           or cg.paystack_subaccount_code is not null)
  loop
    if lat is null or c.home_lat is null then
      continue;
    end if;
    dist := private.distance_km(c.home_lat, c.home_lng, lat, lng);
    if dist > c.travel_radius_km then
      continue;
    end if;
    if exists (
      select 1 from private.request_slots(req.id) s
      where not private.caregiver_free(c.id, s.slot_start, s.slot_end, buffer)
    ) then
      continue;
    end if;

    select round(avg(rv.rating), 1), count(*) into avg_rating, n_reviews
    from public.reviews rv where rv.caregiver_id = c.id and rv.visible;
    select count(*), count(*) filter (where b.family_profile_id = req.family_profile_id) into n_done, n_family
    from public.bookings b where b.caregiver_id = c.id and b.status = 'completed';

    total := 0;
    why := '[]'::jsonb;

    pts := round(least(coalesce(c.years_experience, 0), 10) / 10.0 * (w ->> 'experience')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'experience', 'points', pts, 'text',
      case when coalesce(c.years_experience, 0) = 0 then 'Less than a year of caregiving experience'
           when c.years_experience = 1 then '1 year of caregiving experience'
           else c.years_experience || ' years of caregiving experience' end);

    pts := round(greatest(0, 1 - dist / greatest(c.travel_radius_km, 1)) * (w ->> 'distance')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'distance', 'points', pts, 'text',
      'About ' || dist || ' km away (travels up to ' || c.travel_radius_km || ' km)');

    if n_reviews > 0 then
      pts := round((avg_rating - 1) / 4.0 * (w ->> 'rating')::numeric, 1);
      why := why || jsonb_build_object('key', 'rating', 'points', pts, 'text',
        'Rated ' || avg_rating || ' out of 5 from ' || n_reviews || case when n_reviews = 1 then ' review' else ' reviews' end);
    else
      pts := round(0.5 * (w ->> 'rating')::numeric, 1);
      why := why || jsonb_build_object('key', 'rating', 'points', pts, 'text', 'No ratings yet');
    end if;
    total := total + pts;

    pts := round(least(n_done, 20) / 20.0 * (w ->> 'completed')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'completed', 'points', pts, 'text',
      case when n_done = 0 then 'No completed bookings yet'
           when n_done = 1 then '1 completed booking'
           else n_done || ' completed bookings' end);

    spoken := array(select l from unnest(c.languages) l where l = any (rec.languages));
    if coalesce(array_length(rec.languages, 1), 0) = 0 then
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text', 'Languages at home not given');
    elsif coalesce(array_length(spoken, 1), 0) > 0 then
      pts := (w ->> 'language')::numeric;
      why := why || jsonb_build_object('key', 'language', 'points', pts, 'text', 'Speaks ' || array_to_string(spoken, ', '));
    else
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text',
        'Does not speak ' || array_to_string(rec.languages, ' or '));
    end if;
    total := total + pts;

    if n_family > 0 then
      pts := (w ->> 'history')::numeric;
      total := total + pts;
      why := why || jsonb_build_object('key', 'history', 'points', pts, 'text',
        'Has cared for this family before (' || n_family || case when n_family = 1 then ' booking)' else ' bookings)' end);
    end if;

    caregiver_id := c.id;
    distance_km := dist;
    rating := avg_rating;
    review_count := n_reviews;
    completed_count := n_done;
    score := round(total, 1);
    reasons := why;
    return next;
  end loop;
end;
$$;


-- quote_request: unchanged apart from the care-package check.
create or replace function public.quote_request(
  p_service_code text,
  p_package_code text,
  p_hours numeric,
  p_weekdays integer[] default null,
  p_international boolean default null,
  p_start_date date default null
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
  needs_review boolean,
  dated_uplift_kobo bigint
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
  dated_uplift_kobo := 0;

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
    dated_uplift_kobo := private.dated_uplift(amount, pkg.kind, p_start_date, p_weekdays);
    amount := amount + dated_uplift_kobo;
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
    when (intl or private.service_includes(svc.code, 'special_needs_companion'))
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


-- create_booking_request: unchanged apart from the care-package check.
create or replace function public.create_booking_request(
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
  if private.service_includes(p_service_code, 'special_needs_companion') and not exists (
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

  select * into q from public.quote_request(p_service_code, p_package_code, p_hours, p_weekdays, null, p_start_date);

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


-- accept_quote: unchanged apart from the care-package check.
create or replace function public.accept_quote(p_quote_id uuid, p_recipient_id uuid, p_terms_accepted boolean default false)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
  r public.care_recipients;
  starts timestamptz;
  ends timestamptz;
  family_country text;
  new_id uuid;
begin
  q := private.open_quote_for_family(p_quote_id);
  if not coalesce(p_terms_accepted, false) then
    raise exception 'Confirm that you agree to the terms' using errcode = 'P0001', hint = 'terms';
  end if;

  select * into r from public.care_recipients where id = p_recipient_id;
  if r.id is null or r.archived_at is not null
     or not (r.family_profile_id = private.current_profile_id() or private.contact_can_manage(r.id)) then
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
  if private.service_includes(q.service_code, 'special_needs_companion') and not exists (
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

  starts := (q.start_date + q.start_time) at time zone 'Africa/Lagos';
  if starts <= now() then
    raise exception 'The start date in this quote has passed. Contact us for a new one' using errcode = 'P0001', hint = 'expired';
  end if;
  -- The last care day's visit must fit before the end, as request_slots only counts visits that
  -- start before it.
  ends := ((q.end_date + q.start_time) at time zone 'Africa/Lagos') + make_interval(mins => (q.hours_per_day * 60)::integer);

  select p.country into family_country from public.profiles p where p.id = r.family_profile_id;

  insert into public.booking_requests (
    family_profile_id, care_recipient_id, service_code, package_code, area_id, start_at, end_at, hours,
    schedule_rule, duties, notes, quoted_service_kobo, is_diaspora, contact_method, terms_accepted_at, quote_id
  ) values (
    r.family_profile_id, r.id, q.service_code, null, r.area_id, starts, ends, q.hours_per_day,
    case when q.end_date > q.start_date then jsonb_build_object(
      'weekdays', to_jsonb(array(select distinct unnest(q.weekdays) order by 1)),
      'start_time', to_char(q.start_time, 'HH24:MI'), 'hours_per_day', q.hours_per_day)
    end,
    left(trim(q.title) || case when trim(q.description) <> '' then E'\n\n' || trim(q.description) else '' end, 2000),
    '',
    q.price_kobo, coalesce(family_country, 'NG') <> 'NG', 'email', now(), q.id
  )
  returning id into new_id;

  update public.quotes
  set status = 'accepted', responded_at = now(), request_id = new_id, family_profile_id = r.family_profile_id
  where id = q.id;
  return new_id;
end;
$$;


-- choose_caregiver: unchanged apart from the care-package check.
create or replace function public.choose_caregiver(p_shortlist_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  sl public.shortlists;
  req public.booking_requests;
  pkg public.packages;
  fee_bps integer;
  commission_bps integer;
  commission bigint;
  assessment bigint;
  new_id uuid;
begin
  select * into sl from public.shortlists where id = p_shortlist_id;
  if sl.id is null or sl.sent_to_family_at is null then
    raise exception 'Caregiver not found' using errcode = 'P0002';
  end if;
  req := private.family_side(sl.request_id);
  if req.status <> 'shortlisted' then
    raise exception 'This request is no longer open' using errcode = 'P0001', hint = 'status';
  end if;
  if not exists (select 1 from private.match_rows(req.id) m where m.caregiver_id = sl.caregiver_id) then
    raise exception 'Sorry, this caregiver is no longer free for these times. Choose another, or a coordinator will contact you'
      using errcode = 'P0001', hint = 'unavailable';
  end if;

  if req.package_code is not null then
    select * into pkg from public.packages where code = req.package_code;
  end if;
  fee_bps := coalesce((private.setting_json('family_fee_bps') ->> case when req.is_diaspora then 'international' else 'local' end)::integer, 0);
  commission_bps := coalesce(
    (select q.commission_bps from public.quotes q where q.id = req.quote_id),
    pkg.commission_bps, (private.setting_json('commission_bps') ->> 'hourly')::integer, 0);
  commission := private.apply_bps(req.quoted_service_kobo, commission_bps);
  assessment := case
    when (req.is_diaspora or private.service_includes(req.service_code, 'special_needs_companion'))
     and not exists (select 1 from public.bookings b where b.family_profile_id = req.family_profile_id and b.assessment_fee_kobo > 0)
    then coalesce(private.setting_num('care_assessment_fee_kobo'), 0)::bigint
    else 0
  end;

  insert into public.bookings (
    request_id, caregiver_id, family_profile_id, care_recipient_id, status, start_at, end_at,
    service_kobo, fee_kobo, assessment_fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo
  ) values (
    req.id, sl.caregiver_id, req.family_profile_id, req.care_recipient_id, 'awaiting_payment', req.start_at, req.end_at,
    req.quoted_service_kobo, private.apply_bps(req.quoted_service_kobo, fee_bps), assessment,
    commission_bps, commission, req.quoted_service_kobo - commission
  )
  returning id into new_id;
  update public.shortlists set chosen = true where id = sl.id;
  update public.booking_requests set status = 'booked' where id = req.id;
  return new_id;
end;
$$;


