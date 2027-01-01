-- The rate card matches the handover document (revised December 2026).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

select results_eq(
  $$ select code from public.services where active order by sort_order $$,
  $$ values ('companionship'::text), ('personal_care'), ('childcare'), ('postpartum'), ('special_needs_companion'),
            ('domestic_help'), ('appointment_accompaniment'),
            ('home_support'), ('new_baby_bundle'), ('special_needs_family'), ('parent_care_plan') $$,
  'seven services, then four care packages, in the order families see them (dementia care is paused)'
);

select results_eq(
  $$ select service_code, kind::text, hours, days, price_kobo, commission_bps from public.packages
     where active and service_code <> 'appointment_accompaniment'
       and service_code in (select code from public.services where components is null) order by sort_order $$,
  $$ values
       ('companionship'::text,     'shift'::text, 8.0::numeric, 1,  1800000::bigint, 2000),
       ('companionship',           'weekly',  8.0, 5,  6500000, 2000),
       ('companionship',           'monthly', 8.0, 5, 25000000, 1500),
       ('personal_care',           'shift',   8.0, 1,  1800000, 2000),
       ('personal_care',           'weekly',  8.0, 5,  6500000, 2000),
       ('personal_care',           'monthly', 8.0, 5, 25000000, 1500),
       ('childcare',               'shift',   8.0, 1,  1500000, 2000),
       ('childcare',               'weekly',  8.0, 5,  6000000, 2000),
       ('childcare',               'monthly', 8.0, 5, 20000000, 1500),
       ('postpartum',              'shift',   8.0, 1,  2000000, 2000),
       ('postpartum',              'weekly',  8.0, 5,  8500000, 2000),
       ('postpartum',              'monthly', 8.0, 5, 30000000, 1500),
       ('special_needs_companion', 'shift',   8.0, 1,  2500000, 2000),
       ('special_needs_companion', 'weekly',  8.0, 5, 10000000, 2000),
       ('special_needs_companion', 'monthly', 8.0, 5, 35000000, 1500),
       ('domestic_help',           'shift',   8.0, 1,  1500000, 2000),
       ('domestic_help',           'weekly',  8.0, 5,  6000000, 2000),
       ('domestic_help',           'monthly', 8.0, 5, 20000000, 1500) $$,
  'daily, weekly and monthly prices for each home-care service (8-hour days, 5 days a week)'
);

select results_eq(
  $$ select code, hours, price_kobo from public.packages where active and service_code = 'appointment_accompaniment' order by sort_order $$,
  $$ values ('hospital_accompaniment'::text, 8.0::numeric, 1500000::bigint), ('hospital_day_shift', 12.0, 1800000), ('hospital_night_shift', 12.0, 2000000) $$,
  'hospital support: accompaniment up to 8 hours, 12-hour day and night shifts'
);

select is((select count(*)::int from public.services where is_clinical), 0, 'no clinical service is offered');
select is((select count(*)::int from public.services where transport_at_cost), 0, 'caregivers cover their own journey: no service bills transport');
select ok((select needs_review from public.services where code = 'postpartum'), 'postpartum is sensitive');
select ok((select needs_review from public.services where code = 'special_needs_companion'), 'special needs is sensitive');
select ok((select needs_review from public.services where code = 'personal_care'), 'personal care is reviewed before matching');
select ok((select needs_review from public.services where code = 'dementia_care'), 'dementia care is reviewed before matching');

-- Weekend and public holiday rates. A test holiday on Wednesday 3 February 2027; 9 January 2027 is a Saturday.
insert into public.public_holidays (day, name) values ('2027-02-03', 'Test holiday') on conflict (day) do nothing;
select is(private.dated_uplift(1800000, 'shift', '2027-01-06', null), 0::bigint, 'a weekday costs the plan price');
select is(private.dated_uplift(1800000, 'shift', '2027-01-09', null), 360000::bigint, 'a Saturday adds 20%');
select is(private.dated_uplift(1800000, 'shift', '2027-02-03', null), 900000::bigint, 'a public holiday adds 50%');
select is(private.dated_uplift(8500000, 'weekly', '2027-01-04', array[1,2,3,4,6]), 340000::bigint,
  'a week with one Saturday adds 20% of one care day (the price shared over 5 days)');
select is(private.dated_uplift(8500000, 'weekly', '2027-02-01', array[1,2,3,4,5]), 850000::bigint,
  'a holiday inside a week adds 50% of that day, and only that day');
select is(private.dated_uplift(1800000, 'shift', null, null), 0::bigint, 'no start date, no extra');
select is((select count(*)::int from public.packages where active and (service_code is null or hours > 12)), 0, 'no any-service or live-in plan is on sale');

select is((select value from public.settings where key = 'payment_mode'), '"hold_and_release"'::jsonb, 'caregivers are paid from the Loving Keepers balance');
select is((select value from public.settings where key = 'commission_bps'),
  '{"hourly": 2000, "shift": 2000, "weekly": 2000, "monthly": 1500}'::jsonb, 'commission 20% / 15%');
select is((select value from public.settings where key = 'family_fee_bps'),
  '{"local": 300, "international": 500}'::jsonb, 'family fee 3% / 5%');
select is((select value from public.settings where key = 'care_assessment_fee_kobo'), '1000000'::jsonb, 'assessment fee ₦10,000');
select is((select value from public.settings where key = 'special_needs_package_uplift_bps'), '2000'::jsonb, 'special-needs packages +20%');
select is((select value from public.settings where key = 'family_care_circle_monthly_kobo'), '2000000'::jsonb, 'Care Circle ₦20,000 a month');
select is((select value from public.settings where key = 'review_window_hours'), '24'::jsonb, 'review window 24 hours');
select is((select value from public.settings where key = 'min_lead_time_hours'), '24'::jsonb, 'bookings start 24 hours ahead');
select is((select value from public.settings where key = 'travel_buffer_minutes'), '60'::jsonb, '60-minute travel buffer');
select is((select value -> 'family' from public.settings where key = 'cancellation_rules'),
  '[{"min_hours_before": 24, "caregiver_share_bps": 0}, {"min_hours_before": 5, "caregiver_share_bps": 2500}, {"min_hours_before": 0, "caregiver_share_bps": 5000}]'::jsonb,
  'family cancellation rules');
select is((select count(*)::int from public.service_areas where active and state = 'Lagos'), 4, 'four Lagos LGAs open');
select is((select value from public.settings where key = 'require_phone_verification'), 'false'::jsonb, 'phone verification paused until an SMS provider is chosen');

select * from finish();
rollback;
