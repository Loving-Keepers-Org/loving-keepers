-- Dementia care, and weekend and public holiday rates.
--
-- 1. A new service, "Dementia care and companionship", with daily, weekly and monthly plans. Every
--    request is reviewed first, and only caregivers approved for the service are matched.
-- 2. Weekend and public holiday rates: each care day that falls on a Saturday or Sunday costs
--    weekend_uplift_bps more (20%), and each care day on a public holiday holiday_uplift_bps more
--    (50%, instead of the weekend rate). A care day's price is the plan's price divided by its care
--    days in the period. quote_request works this out from the start date, so the stored request
--    price, the booking and the payment include it.
-- 3. public_holidays: the dates, kept by admins. Fixed 2027 holidays are added here; Eid and Mawlid
--    dates are added by an admin once the Federal Government declares them.

-- ---------------------------------------------------------------------------
-- 1. Dementia care
-- ---------------------------------------------------------------------------
update public.services set sort_order = sort_order + 1 where sort_order >= 2 and code <> 'dementia_care';

insert into public.services (code, name, description, hourly_rate_kobo, min_hours, needs_review, transport_at_cost, sort_order)
values ('dementia_care', 'Dementia care and companionship',
        'Patient, non-clinical support for people living with dementia or memory loss: company, familiar routines and a safe day at home.',
        300000, 5, true, false, 2)
on conflict (code) do nothing;

insert into public.packages (code, name, service_code, kind, hours, days, price_kobo, commission_bps, special_needs_uplift, needs_review, sort_order)
values
  ('dementia_care_daily',   'One day, 8 hours',               'dementia_care', 'shift',   8, 1,  2400000, 2000, false, false, 15),
  ('dementia_care_weekly',  '5 days, 8 hours a day',          'dementia_care', 'weekly',  8, 5, 11500000, 2000, false, false, 16),
  ('dementia_care_monthly', '20 days a month, 8 hours a day', 'dementia_care', 'monthly', 8, 5, 44000000, 1500, false, false, 17)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Rates and the holiday list
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description)
values
  ('weekend_uplift_bps', '2000', true, 'Added to each care day on a Saturday or Sunday, in basis points (2000 = 20%).'),
  ('holiday_uplift_bps', '5000', true, 'Added to each care day on a public holiday, in basis points (5000 = 50%). Replaces the weekend rate on that day.')
on conflict (key) do nothing;

create table public.public_holidays (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  name text not null check (length(trim(name)) between 2 and 80),
  created_at timestamptz not null default now()
);

alter table public.public_holidays enable row level security;
create policy "anyone reads public holidays" on public.public_holidays for select to anon, authenticated using (true);
create policy "admins manage public holidays" on public.public_holidays for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.public_holidays to anon, authenticated;
grant insert, update, delete on public.public_holidays to authenticated;
grant all on public.public_holidays to service_role;

create trigger audit_row after insert or update or delete on public.public_holidays
  for each row execute function private.audit_row();

insert into public.public_holidays (day, name) values
  ('2027-01-01', 'New Year''s Day'),
  ('2027-03-26', 'Good Friday'),
  ('2027-03-29', 'Easter Monday'),
  ('2027-05-01', 'Workers'' Day'),
  ('2027-06-12', 'Democracy Day'),
  ('2027-10-01', 'Independence Day'),
  ('2027-12-25', 'Christmas Day'),
  ('2027-12-26', 'Boxing Day')
on conflict (day) do nothing;

-- ---------------------------------------------------------------------------
-- 3. The extra for weekends and holidays
-- ---------------------------------------------------------------------------
-- The care days of a plan starting on p_start: the start day for a daily plan, else the days in the
-- week or month that fall on the chosen weekdays (0 = Sunday ... 6 = Saturday).
create or replace function private.care_days(p_kind public.package_kind, p_start date, p_weekdays integer[])
returns setof date
language sql stable
set search_path = ''
as $$
  select p_start where p_kind = 'shift'
  union all
  select d::date
  from generate_series(
    p_start,
    case when p_kind = 'weekly' then p_start + 6 else (p_start + interval '1 month')::date - 1 end,
    interval '1 day'
  ) d
  where p_kind <> 'shift' and extract(dow from d)::integer = any(p_weekdays)
$$;

-- What weekends and public holidays add to a plan's price.
create or replace function private.dated_uplift(p_amount bigint, p_kind public.package_kind, p_start date, p_weekdays integer[])
returns bigint
language plpgsql stable
set search_path = ''
as $$
declare
  weekend integer := coalesce(private.setting_num('weekend_uplift_bps'), 0)::integer;
  holiday integer := coalesce(private.setting_num('holiday_uplift_bps'), 0)::integer;
  n integer;
  total_bps bigint;
begin
  if p_start is null or p_amount is null then
    return 0;
  end if;
  select count(*),
         coalesce(sum(case
           when exists (select 1 from public.public_holidays h where h.day = c.day) then holiday
           when extract(dow from c.day) in (0, 6) then weekend
           else 0
         end), 0)
    into n, total_bps
  from private.care_days(p_kind, p_start, p_weekdays) as c(day);
  if n = 0 then
    return 0;
  end if;
  return round(p_amount::numeric * total_bps / n / 10000)::bigint;
end;
$$;

revoke execute on function private.care_days(public.package_kind, date, integer[]) from public, anon;
revoke execute on function private.dated_uplift(bigint, public.package_kind, date, integer[]) from public, anon;

-- quote_request takes the start date and reports the weekend and holiday extra (dated_uplift_kobo),
-- which is included in service_kobo.
drop function public.quote_request(text, text, numeric, integer[], boolean);

create function public.quote_request(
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

revoke execute on function public.quote_request(text, text, numeric, integer[], boolean, date) from public, anon;
grant execute on function public.quote_request(text, text, numeric, integer[], boolean, date) to authenticated, service_role;

-- create_booking_request: unchanged apart from passing the start date to quote_request.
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
