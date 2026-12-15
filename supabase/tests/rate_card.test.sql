-- The seeded rate card matches the PRD (acceptance for build step 1).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

select results_eq(
  $$ select code, hourly_rate_kobo, min_hours from public.services order by sort_order $$,
  $$ values
       ('domestic_help'::text,             160000::bigint, 5),
       ('companionship',                   200000, 5),
       ('childcare',                       200000, 5),
       ('appointment_accompaniment',       250000, 5),
       ('postpartum',                      250000, 5),
       ('special_needs_companion',         300000, 5) $$,
  'six services at the PRD hourly rates with a 5-hour minimum'
);

select results_eq(
  $$ select code, price_kobo, commission_bps from public.packages order by sort_order $$,
  $$ values
       ('day_shift'::text,     1800000::bigint, 2000),
       ('overnight_shift',     2000000, 2000),
       ('weekly_live_out',     5500000, 2000),
       ('monthly_live_out',   20000000, 1500),
       ('monthly_live_in',    22000000, 1500) $$,
  'five packages at the PRD prices and commission'
);

select is((select count(*)::int from public.services where is_clinical), 0, 'no clinical service is offered');
select ok((select transport_at_cost from public.services where code = 'appointment_accompaniment'), 'accompaniment bills transport at cost');
select ok((select needs_review from public.services where code = 'postpartum'), 'postpartum is sensitive');
select ok((select needs_review from public.services where code = 'special_needs_companion'), 'special needs is sensitive');
select ok((select needs_review from public.packages where code = 'overnight_shift'), 'overnight is sensitive');
select ok((select needs_review from public.packages where code = 'monthly_live_in'), 'live-in is sensitive');

select is((select value from public.settings where key = 'payment_mode'), '"split_at_payment"'::jsonb, 'launch payment mode');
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
select is((select count(*)::int from public.service_areas where active and city = 'Lagos'), 3, 'three Lagos clusters');
select is((select value from public.settings where key = 'require_phone_verification'), 'false'::jsonb, 'phone verification paused until an SMS provider is chosen');

select * from finish();
rollback;
