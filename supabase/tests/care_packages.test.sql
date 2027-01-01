-- Care packages: monthly plans that combine services, done by one caregiver who is approved for each.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
-- Requests here start sooner than the 72 hours reviewed care now needs (offer_rollover.test.sql covers that).
update public.settings set value = '24' where key = 'review_lead_time_hours';

-- ---------------------------------------------------------------- the packages
select results_eq(
  $$ select code, components from public.services where components is not null order by sort_order $$,
  $$ values ('home_support'::text, array['personal_care', 'domestic_help']::text[]),
            ('new_baby_bundle', array['postpartum', 'domestic_help']),
            ('special_needs_family', array['special_needs_companion', 'domestic_help']),
            ('parent_care_plan', array['companionship', 'appointment_accompaniment']) $$,
  'four care packages, each listing the services it includes'
);
select results_eq(
  $$ select service_code, kind::text, hours, days, price_kobo, commission_bps from public.packages
     where active and service_code in (select code from public.services where components is not null) order by sort_order $$,
  $$ values ('home_support'::text, 'monthly'::text, 8.0::numeric, 5, 29000000::bigint, 1500),
            ('new_baby_bundle', 'monthly', 8.0, 5, 34000000, 1500),
            ('special_needs_family', 'monthly', 8.0, 5, 40000000, 1500),
            ('parent_care_plan', 'monthly', 8.0, 5, 35000000, 3586) $$,
  'one monthly plan each, 20 days a month, 8 hours a day, at the agreed prices'
);
select is(29000000 - private.apply_bps(29000000, 1500), 24650000::bigint, 'Home Support pays the caregiver ₦246,500');
select is(35000000 - private.apply_bps(35000000, 3586), 22449000::bigint, 'Parent Care Plan pays the caregiver about ₦224,500');
select ok((select bool_and(needs_review) from public.services where components is not null),
  'a coordinator reviews every package request before matching');
select throws_ok($$ insert into public.services (code, name, components, hourly_rate_kobo, min_hours) values ('x_pkg', 'X', array['companionship'], 100, 1) $$,
  '23514', null, 'a package includes at least two services');

select is(private.service_parts('home_support'), array['personal_care', 'domestic_help'], 'a package stands for its services');
select is(private.service_parts('childcare'), array['childcare'], 'a single service stands for itself');
select ok(private.service_includes('special_needs_family', 'special_needs_companion'), 'the special-needs package includes special-needs care');
select ok(not private.service_includes('home_support', 'special_needs_companion'), 'Home Support does not');

-- ---------------------------------------------------------------- matching
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000017f1', 'cp.family@example.test', '{"role":"family","full_name":"Ngozi Package","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000017c1', 'cp.cg1@example.test', '{"role":"caregiver","full_name":"Both Services"}'),
  ('00000000-0000-0000-0000-0000000017c2', 'cp.cg2@example.test', '{"role":"caregiver","full_name":"One Service"}'),
  ('00000000-0000-0000-0000-0000000017c3', 'cp.cg3@example.test', '{"role":"caregiver","full_name":"Package Only"}');

create temporary table cp_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000017f1') as fam,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on cp_ids to authenticated;

create temporary table cp_cg on commit drop as
select split_part(p.full_name, ' ', 1) as who, c.id
from public.caregivers c join public.profiles p on p.id = c.profile_id
where p.user_id::text like '00000000-0000-0000-0000-0000000017c%';

update public.caregivers c set
  status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from cp_ids),
  age_groups = '{infant,child,teen,adult,older_adult}', years_experience = 2, languages = '{English}',
  paystack_subaccount_code = 'ACCT_test', paystack_recipient_code = 'RCP_test'
where c.id in (select id from cp_cg);
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'personal_care', 'approved' from cp_cg where who in ('Both', 'One');
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'domestic_help', 'approved' from cp_cg where who = 'Both';
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'home_support', 'approved' from cp_cg where who = 'Package';
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select id, d, '07:00', '22:00' from cp_cg, generate_series(0, 6) d;

insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone, consent_recorded_at)
select '00000000-0000-0000-0000-0000000017a1', fam, 'Papa Package', 'older_adult', '9 Admiralty Way, Lekki', lekki, 'Ada', '+2348030000017', now() from cp_ids;

insert into public.booking_requests (id, family_profile_id, care_recipient_id, service_code, area_id, start_at, end_at, hours, quoted_service_kobo)
select '00000000-0000-0000-0000-0000000017b1', fam, '00000000-0000-0000-0000-0000000017a1', 'home_support', lekki,
       (day + time '09:00') at time zone 'Africa/Lagos', (day + time '17:00') at time zone 'Africa/Lagos', 8, 29000000
from cp_ids;

select results_eq(
  $$ select split_part(p.full_name, ' ', 1) from private.match_rows('00000000-0000-0000-0000-0000000017b1') m
     join public.caregivers c on c.id = m.caregiver_id join public.profiles p on p.id = c.profile_id
     where p.user_id::text like '00000000-0000-0000-0000-0000000017c%' $$,
  $$ values ('Both'::text) $$,
  'only a caregiver approved for every service in the package is matched'
);

-- ---------------------------------------------------------------- the family books
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000017f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select is((select service_kobo from public.quote_request('home_support', 'home_support_monthly', null, array[1,2,3,4,5], false, null)),
  29000000::bigint, 'Home Support is quoted at its monthly price');
select is((select assessment_fee_kobo from public.quote_request('special_needs_family', 'special_needs_family_monthly', null, array[1,2,3,4,5], false, null)),
  1000000::bigint, 'the special-needs package carries the one-time care assessment, like special-needs care');
select is((select assessment_fee_kobo from public.quote_request('home_support', 'home_support_monthly', null, array[1,2,3,4,5], false, null)),
  0::bigint, 'Home Support does not');
select throws_ok(
  $$ select public.create_booking_request('00000000-0000-0000-0000-0000000017a1', 'special_needs_family', 'special_needs_family_monthly',
       (select day + 7 from cp_ids), '09:00', null, array[1,2,3,4,5], '', '') $$,
  'P0001', 'Fill in the Special Needs Support Passport first', 'the special-needs package needs the Support Passport filled in');
select throws_ok(
  $$ select public.quote_request('home_support', 'childcare_monthly', null, array[1,2,3,4,5], false, null) $$,
  'P0001', 'Choose a package', 'a package service takes only its own plan');

reset role;
select * from finish();
rollback;
