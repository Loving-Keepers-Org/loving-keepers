-- Matching: filters, ranking with reasons, shortlist rules, the family's choice and who sees what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000006f1', 'm.family@example.test',   '{"role":"family","full_name":"Kemi Adebayo","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000006f2', 'm.stranger@example.test', '{"role":"family","full_name":"Stranger Two","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000006e1', 'm.coord@example.test',    '{"role":"family","full_name":"Coordinator Three"}'),
  ('00000000-0000-0000-0000-0000000006c1', 'm.cg1@example.test', '{"role":"caregiver","full_name":"Amaka Obi"}'),
  ('00000000-0000-0000-0000-0000000006c2', 'm.cg2@example.test', '{"role":"caregiver","full_name":"Bola Martins"}'),
  ('00000000-0000-0000-0000-0000000006c3', 'm.cg3@example.test', '{"role":"caregiver","full_name":"Chi Far"}'),
  ('00000000-0000-0000-0000-0000000006c4', 'm.cg4@example.test', '{"role":"caregiver","full_name":"Dayo Childcare"}'),
  ('00000000-0000-0000-0000-0000000006c5', 'm.cg5@example.test', '{"role":"caregiver","full_name":"Efe Suspended"}'),
  ('00000000-0000-0000-0000-0000000006c6', 'm.cg6@example.test', '{"role":"caregiver","full_name":"Femi Blocked"}'),
  ('00000000-0000-0000-0000-0000000006c7', 'm.cg7@example.test', '{"role":"caregiver","full_name":"Gbenga Mornings"}'),
  ('00000000-0000-0000-0000-0000000006c8', 'm.cg8@example.test', '{"role":"caregiver","full_name":"Hauwa Dayoff"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000006e1';

create temporary table m_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000006f1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000006f2') as stranger,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  (select id from public.service_areas where state = 'Lagos' and name = 'Ikeja') as ikeja,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on m_ids to authenticated;

create temporary table m_cg on commit drop as
select split_part(p.full_name, ' ', 1) as who, c.id
from public.caregivers c join public.profiles p on p.id = c.profile_id
where p.user_id::text like '00000000-0000-0000-0000-0000000006c%';
grant select on m_cg to authenticated;

-- Every caregiver: approved, all age groups, 10 km radius, home in Lekki, 07:00 to 22:00 every day.
update public.caregivers c set
  status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from m_ids),
  age_groups = '{infant,child,teen,adult,older_adult}', years_experience = 2, languages = '{English}',
  paystack_subaccount_code = 'ACCT_test', paystack_recipient_code = 'RCP_test'
where c.id in (select id from m_cg);
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'companionship', 'approved' from m_cg where who <> 'Dayo';
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'childcare', 'approved' from m_cg where who = 'Dayo';
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'postpartum', 'approved' from m_cg where who = 'Bola';
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select m.id, d, '07:00', case when m.who = 'Gbenga' then '12:00'::time else '22:00'::time end
from m_cg m, generate_series(0, 6) d;

update public.caregivers set years_experience = 8, languages = '{Yoruba,English}' where id = (select id from m_cg where who = 'Amaka');
update public.caregivers set home_lat = 6.4800, home_lng = 3.5000 where id = (select id from m_cg where who = 'Bola');
update public.caregivers set home_area_id = (select ikeja from m_ids) where id = (select id from m_cg where who = 'Chi');
update public.caregivers set status = 'suspended' where id = (select id from m_cg where who = 'Efe');
insert into public.family_blocks (family_profile_id, caregiver_id) select fam, (select id from m_cg where who = 'Femi') from m_ids;
insert into public.availability_blocks (caregiver_id, starts_on, ends_on) select (select id from m_cg where who = 'Hauwa'), day, day from m_ids;

-- The family: Mama (older adult, Yoruba at home) and Funke (adult, new mother).
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone, languages)
select '00000000-0000-0000-0000-0000000006a1', fam, 'Mama Adebayo', 'older_adult', '4 Bourdillon Road, Ikoyi', lekki, 'Tunde', '+2348030000006', '{Yoruba}' from m_ids;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000006a2', fam, 'Funke Adebayo', 'adult', '4 Bourdillon Road, Ikoyi', lekki, 'Tunde', '+2348030000006' from m_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-0000000006a1', 'recipient_consent', 'Mama Adebayo');
select public.record_care_consent('00000000-0000-0000-0000-0000000006a2', 'recipient_consent', 'Funke Adebayo');
create temporary table m_req (name text, id uuid) on commit drop;
insert into m_req select 'one', public.create_booking_request('00000000-0000-0000-0000-0000000006a1', 'companionship', null, day, '09:00', 6, null, 'Company and lunch', '') from m_ids;
-- Starts 30 minutes after the first one ends: inside the 60-minute travel buffer.
insert into m_req select 'two', public.create_booking_request('00000000-0000-0000-0000-0000000006a1', 'companionship', null, day, '15:30', 5, null, '', '') from m_ids;
insert into m_req select 'baby', public.create_booking_request('00000000-0000-0000-0000-0000000006a2', 'postpartum', null, day + 1, '08:00', 6, null, '', '') from m_ids;

select throws_ok($$ select * from public.match_candidates((select id from m_req where name = 'one')) $$,
  '42501', null, 'a family cannot see the ranked list');
select is((select count(*)::int from public.shortlists), 0, 'a family cannot read shortlists directly');

-- A coordinator without two-step sign-in sees nothing either.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006e1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.match_candidates((select id from m_req where name = 'one')) $$,
  '42501', null, 'staff need two-step sign-in to match');

-- ---------------------------------------------------------------- coordinator
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006e1","role":"authenticated","aal":"aal2"}', true);
create temporary table m_list on commit drop as
select * from public.match_candidates((select id from m_req where name = 'one'));

select results_eq($$ select full_name from m_list order by score desc $$,
  $$ values ('Amaka Obi'), ('Bola Martins') $$, 'only caregivers who pass every filter, best first');
select ok(not exists (select 1 from m_list where full_name like 'Chi%'), 'beyond their travel radius: left out');
select ok(not exists (select 1 from m_list where full_name like 'Dayo%'), 'not approved for the service: left out');
select ok(not exists (select 1 from m_list where full_name like 'Efe%'), 'suspended: left out');
select ok(not exists (select 1 from m_list where full_name like 'Femi%'), 'blocked by the family: left out');
select ok(not exists (select 1 from m_list where full_name like 'Gbenga%'), 'not available for every hour: left out');
select ok(not exists (select 1 from m_list where full_name like 'Hauwa%'), 'day off that date: left out');
select is((select score from m_list where full_name = 'Amaka Obi'), 61.0::numeric,
  'score: 8 years (16) + same area (20) + no ratings (10) + no bookings (0) + speaks Yoruba (15)');
select ok((select reasons @> '[{"key":"language","text":"Speaks Yoruba"}]' from m_list where full_name = 'Amaka Obi'),
  'the reasons say why');
select ok((select reasons @> '[{"key":"language","text":"Does not speak Yoruba"}]' from m_list where full_name = 'Bola Martins'),
  'and why not');
select ok((select bool_and(phone is null or phone <> '') from m_list), 'coordinators get the phone number column to ring');

select throws_ok($$ select public.add_to_shortlist((select id from m_req where name = 'one'), (select id from m_cg where who = 'Chi')) $$,
  'P0001', null, 'a caregiver who fails the filters cannot be shortlisted');
create temporary table m_sl (who text, id uuid) on commit drop;
grant select on m_sl to authenticated;
insert into m_sl select 'Amaka', public.add_to_shortlist((select id from m_req where name = 'one'), (select id from m_cg where who = 'Amaka'));
insert into m_sl select 'Bola', public.add_to_shortlist((select id from m_req where name = 'one'), (select id from m_cg where who = 'Bola'));
select is((select count(*)::int from public.shortlists where request_id = (select id from m_req where name = 'one')), 2,
  'two caregivers shortlisted, with their scores');

select throws_ok($$ select public.send_shortlist((select id from m_req where name = 'one'), array[(select id from m_sl where who = 'Amaka')]) $$,
  'P0001', null, 'a profile cannot be sent before availability is confirmed');
select public.confirm_shortlist_availability((select id from m_sl where who = 'Amaka'), true);
select ok((select confirmed_by = (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000006e1')
           from public.shortlists where id = (select id from m_sl where who = 'Amaka')),
  'who confirmed availability is stamped');
select is(public.send_shortlist((select id from m_req where name = 'one'), array[(select id from m_sl where who = 'Amaka')]), 1,
  'one confirmed profile sent');
select is((select status::text from public.booking_requests where id = (select id from m_req where name = 'one')), 'shortlisted',
  'the request shows profiles are waiting for the family');
select throws_ok($$ select public.send_shortlist((select id from m_req where name = 'one'), array[(select id from m_sl where who = 'Amaka')]) $$,
  'P0001', null, 'the same profile cannot be sent twice');
select throws_ok($$ select public.remove_from_shortlist((select id from m_sl where who = 'Amaka')) $$,
  'P0001', null, 'a sent profile cannot be quietly removed');
reset role;
select ok((select count(*) from public.audit_log where entity = 'shortlists'
           and actor_id = (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000006e1')) >= 3,
  'shortlist changes are in the audit log with the coordinator as actor');
set local role authenticated;

-- Sensitive request: reviewed before anything is sent.
create temporary table m_baby on commit drop as
select public.add_to_shortlist((select id from m_req where name = 'baby'), (select id from m_cg where who = 'Bola')) as id;
select public.confirm_shortlist_availability((select id from m_baby), true);
select ok((select needs_review from public.booking_requests where id = (select id from m_req where name = 'baby')),
  'postpartum care is marked for review');
select throws_ok($$ select public.send_shortlist((select id from m_req where name = 'baby'), array[(select id from m_baby)]) $$,
  'P0001', null, 'no profile goes out before the review');
select throws_ok($$ select public.review_booking_request((select id from m_req where name = 'baby'), 'ok') $$,
  'P0001', null, 'the review needs a real note');
select lives_ok($$ select public.review_booking_request((select id from m_req where name = 'baby'), 'Rang Kemi, read the notes; Bola has newborn experience.') $$,
  'the coordinator records the review');
select is(public.send_shortlist((select id from m_req where name = 'baby'), array[(select id from m_baby)]), 1, 'then it can be sent');

-- ---------------------------------------------------------------- the family
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006f1","role":"authenticated","aal":"aal1"}', true);
select results_eq($$ select first_name, services, years_experience from public.request_shortlist((select id from m_req where name = 'one')) $$,
  $$ values ('Amaka'::text, array['Elderly care and companionship']::text[], 8) $$,
  'the family sees the sent profile: first name, services and experience only');
-- The unsent profile stays hidden.
select is((select count(*)::int from public.request_shortlist((select id from m_req where name = 'one'))), 1, 'profiles not sent stay hidden');

-- Photos: the family may open the photo of a caregiver sent to them, nobody else's.
reset role;
insert into storage.objects (bucket_id, name) values
  ('caregiver-photos', (select id from m_cg where who = 'Amaka')::text || '/photo.jpg'),
  ('caregiver-photos', (select id from m_cg where who = 'Chi')::text || '/photo.jpg');
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'caregiver-photos'), 1,
  'the family sees only the photo of the caregiver sent to them');

create temporary table m_booking on commit drop as select public.choose_caregiver((select id from m_sl where who = 'Amaka')) as id;
grant select on m_booking to authenticated;
select results_eq(
  $$ select status::text, service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo from public.bookings where id = (select id from m_booking) $$,
  $$ values ('awaiting_payment'::text, 1200000::bigint, 36000::bigint, 2000, 240000::bigint, 960000::bigint) $$,
  'choosing makes the booking: ₦12,000 care, 3% fee, 20% commission, ₦9,600 to the caregiver');
select is((select status::text from public.booking_requests where id = (select id from m_req where name = 'one')), 'booked',
  'the request is booked');
select throws_ok($$ select public.choose_caregiver((select id from m_sl where who = 'Amaka')) $$,
  'P0001', null, 'a caregiver cannot be chosen twice');
select throws_ok($$ select public.cancel_booking_request((select id from m_req where name = 'one')) $$,
  'P0001', null, 'a booked request is no longer cancelled as a request');

-- ---------------------------------------------------------------- stranger
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006f2","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.request_shortlist((select id from m_req where name = 'one')) $$,
  'P0002', null, 'another family cannot see the profiles');
select throws_ok($$ select public.choose_caregiver((select id from m_baby)) $$,
  'P0002', null, 'another family cannot choose for them');
select is((select count(*)::int from storage.objects where bucket_id = 'caregiver-photos'), 0, 'or open the photos');

-- ---------------------------------------------------------------- after the booking
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006e1","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select full_name from public.match_candidates((select id from m_req where name = 'two')) $$,
  $$ values ('Bola Martins') $$, 'a booked caregiver drops out of requests within the travel buffer');
select throws_ok($$ select public.mark_no_match((select id from m_req where name = 'two'), 'none') $$,
  'P0001', null, 'no match needs a reason for the family');
select lives_ok($$ select public.mark_no_match((select id from m_req where name = 'two'), 'Every caregiver nearby is booked that afternoon.') $$,
  'a request can end with no match');

select * from finish();
rollback;
