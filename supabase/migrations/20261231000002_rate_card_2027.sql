-- The revised rate card from the website handover document (the launch prices were placeholders).
--
-- * Each service has its own daily, weekly and monthly price: a day is one 8-hour daytime shift,
--   a week is 5 working days and a month is 20 working days (5 a week), 8 hours a day.
-- * Hospital support has its own shifts: accompaniment up to 8 hours, and 12-hour bedside day and
--   night shifts. 24-hour cover needs two caregivers and is arranged with a coordinator, so it is
--   not a bookable plan.
-- * A new service, personal care assistance, reviewed by a coordinator before matching.
-- * Overnight and live-in care are no longer standard plans: they are quoted separately.
-- * Caregivers cover their own journey to work, so no service bills transport at cost.
--
-- The old any-service plans are switched off, not deleted: existing requests keep pointing at them.
-- Commission stays at the current settings (20% daily and weekly, 15% monthly) until management
-- confirms the caregiver pay structure. Admins can change every value here in the settings editor.

-- Services: new names and descriptions, the new personal care service, and the order families see.
update public.services set
  name = 'Elderly care and companionship',
  description = 'Support for older adults with everyday activities, company and a comfortable routine.',
  transport_at_cost = false, sort_order = 1
where code = 'companionship';

insert into public.services (code, name, description, hourly_rate_kobo, min_hours, needs_review, transport_at_cost, sort_order)
values ('personal_care', 'Personal care assistance',
        'Help with personal routines and daily activities for people who need extra support to manage everyday life.',
        200000, 5, true, false, 2)
on conflict (code) do nothing;

update public.services set
  name = 'Childcare and nanny services',
  description = 'Dependable childcare from caregivers with relevant childcare experience and suitable training.',
  transport_at_cost = false, sort_order = 3
where code = 'childcare';

update public.services set
  name = 'Mother and baby support',
  description = 'Practical, non-medical support for mothers and families in the early weeks with a newborn.',
  transport_at_cost = false, sort_order = 4
where code = 'postpartum';

update public.services set
  name = 'Special-needs care and support',
  description = 'Everyday care and support for people with additional needs, matched to their requirements and the caregiver''s training and experience.',
  transport_at_cost = false, sort_order = 5
where code = 'special_needs_companion';

update public.services set
  name = 'Domestic and daily living assistance',
  description = 'Practical help with everyday household and living activities for someone who needs extra assistance.',
  transport_at_cost = false, sort_order = 6
where code = 'domestic_help';

update public.services set
  name = 'Hospital accompaniment and bedside companionship',
  description = 'Non-clinical companionship and practical help for appointments, hospital visits and hospital stays.',
  transport_at_cost = false, sort_order = 7
where code = 'appointment_accompaniment';

-- The old any-service plans.
update public.packages set active = false
where code in ('day_shift', 'overnight_shift', 'weekly_live_out', 'monthly_live_out', 'monthly_live_in');

-- Daily, weekly and monthly plans for each home-care service (prices in kobo).
insert into public.packages (code, name, service_code, kind, hours, days, price_kobo, commission_bps, special_needs_uplift, needs_review, sort_order)
select s.code || '_' || p.suffix, p.name, s.code, p.kind::public.package_kind, 8, p.days,
       case p.suffix when 'daily' then s.daily when 'weekly' then s.weekly else s.monthly end,
       p.commission_bps, false, false, s.ord * 10 + p.ord
from (values
  ('companionship',            1,  1800000,  8500000, 32000000),
  ('personal_care',            2,  2000000,  9500000, 36000000),
  ('childcare',                3,  1800000,  8500000, 32000000),
  ('postpartum',               4,  2200000, 10500000, 40000000),
  ('special_needs_companion',  5,  2500000, 12000000, 46000000),
  ('domestic_help',            6,  1800000,  8500000, 32000000)
) as s(code, ord, daily, weekly, monthly)
cross join (values
  ('daily',   1, 'One day, 8 hours',               'shift',   1, 2000),
  ('weekly',  2, '5 days, 8 hours a day',          'weekly',  5, 2000),
  ('monthly', 3, '20 days a month, 8 hours a day', 'monthly', 5, 1500)
) as p(suffix, ord, name, kind, days, commission_bps)
on conflict (code) do nothing;

-- Hospital and appointment support.
insert into public.packages (code, name, service_code, kind, hours, days, price_kobo, commission_bps, special_needs_uplift, needs_review, sort_order)
values
  ('hospital_accompaniment', 'Appointment accompaniment, up to 8 hours', 'appointment_accompaniment', 'shift',  8, 1, 1500000, 2000, false, false, 71),
  ('hospital_day_shift',     'Bedside companionship, 12-hour day shift',   'appointment_accompaniment', 'shift', 12, 1, 1800000, 2000, false, false, 72),
  ('hospital_night_shift',   'Bedside companionship, 12-hour night shift', 'appointment_accompaniment', 'shift', 12, 1, 2000000, 2000, false, false, 73)
on conflict (code) do nothing;
