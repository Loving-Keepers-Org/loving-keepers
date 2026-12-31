-- Shift day: offers, the today view, check-in and check-out, incident and emergency alerts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008f1', 's.family@example.test',   '{"role":"family","full_name":"Adaeze Okafor","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000008f2', 's.stranger@example.test', '{"role":"family","full_name":"Other Family","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000008e1', 's.coord@example.test',    '{"role":"family","full_name":"Coordinator Shift"}'),
  ('00000000-0000-0000-0000-0000000008c1', 's.cg1@example.test', '{"role":"caregiver","full_name":"Bisi Shift"}'),
  ('00000000-0000-0000-0000-0000000008c2', 's.cg2@example.test', '{"role":"caregiver","full_name":"Tunde Other"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000008e1';
update public.settings set value = '"+2348000000001"' where key = 'coordinator_phone';

create temporary table s_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f1') as fam,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000008c1') as cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000008c2') as cg2,
  (select id from public.service_areas where name = 'Lekki and Victoria Island') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on s_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from s_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, paystack_subaccount_code = 'ACCT_bisi', paystack_recipient_code = 'RCP_bisi'
where c.id in ((select cg from s_ids), (select cg2 from s_ids));
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'companionship', 'approved' from public.caregivers where id in ((select cg from s_ids), (select cg2 from s_ids));
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select c, d, '07:00', '22:00' from (select cg as c from s_ids union all select cg2 from s_ids) x, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, lat, lng, mobility_notes,
  emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000008a1', fam, 'Mama Okafor', 'older_adult', '4 Admiralty Way, Lekki', lekki, 6.4474, 3.4723,
  'Uses a walking frame', 'Chidi', '+2348030000008' from s_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-0000000008a1', 'recipient_consent', 'Mama Okafor');
create temporary table s_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-0000000008a1', 'companionship', null, day, '09:00', 6, null,
  'Company, lunch, a short walk', '') as id from s_ids;
grant select on s_req to authenticated, service_role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008e1","role":"authenticated","aal":"aal2"}', true);
create temporary table s_sl on commit drop as select public.add_to_shortlist((select id from s_req), (select cg from s_ids)) as id;
grant select on s_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from s_sl), true);
select public.send_shortlist((select id from s_req), array[(select id from s_sl)]);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f1","role":"authenticated","aal":"aal1"}', true);
create temporary table s_bk on commit drop as select public.choose_caregiver((select id from s_sl)) as id;
grant select on s_bk to authenticated, service_role;
select is((select count(*)::int from public.offers), 0, 'families do not see offers');

-- ---------------------------------------------------------------- offers
reset role;
select results_eq($$ select status::text, expires_at <= (select start_at from public.bookings where id = (select id from s_bk))
                     from public.offers where booking_id = (select id from s_bk) $$,
  $$ values ('sent'::text, true) $$, 'choosing a caregiver sends them an offer that closes before the start');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.my_offers()), 0, 'another caregiver does not see it');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
select results_eq($$ select area_name, pay_kobo, duties, visits, coordinator_phone from public.my_offers() $$,
  $$ values ('Lekki and Victoria Island'::text, 960000::bigint, 'Company, lunch, a short walk'::text, 1, '+2348000000001'::text) $$,
  'the offer shows area, net pay, duties, visits and the coordinator''s number');
select ok((select cancellation_terms like '%25\% of the care price%' from public.my_offers()), 'and the cancellation terms from the settings');
select ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'my_offers' and column_name = 'address'),
  'no address in the offer');
select is((select count(*)::int from public.my_shifts(now() - interval '1 day', now() + interval '10 days')), 0, 'nothing in the today view before accepting');
select throws_ok($$ select public.respond_to_offer((select offer_id from public.my_offers()), false, '') $$, 'P0001', null, 'declining needs a reason');

-- An offer past its time closes; the coordinator can send it again.
reset role;
update public.offers set expires_at = now() - interval '1 minute' where booking_id = (select id from s_bk);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.respond_to_offer((select offer_id from public.my_offers() limit 1), true) $$, 'P0001', null, 'a closed offer cannot be accepted');
select throws_ok($$ select public.reopen_offer((select id from s_bk)) $$, '42501', null, 'caregivers cannot reopen offers');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008e1","role":"authenticated","aal":"aal2"}', true);
select ok(public.reopen_offer((select id from s_bk)) is not null, 'the coordinator sends it again');
select throws_ok($$ select public.reopen_offer((select id from s_bk)) $$, 'P0001', null, 'but not twice');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$ select public.respond_to_offer((select offer_id from public.my_offers() where status = 'sent'), true) $$, 'the caregiver accepts');
select throws_ok($$ select public.respond_to_offer((select offer_id from public.my_offers() where status = 'accepted'), false, 'Changed my mind') $$,
  'P0001', null, 'an answer cannot be changed in the app');

select results_eq($$ select paid, address, emergency_contact_phone from public.my_shifts(now() - interval '1 day', now() + interval '10 days') $$,
  $$ values (false, null::text, null::text) $$, 'accepted but not paid: the visit shows without the address');
select throws_ok($$ select public.check_in((select id from s_bk), (select start_at from public.bookings where id = (select id from s_bk)), 6.4474, 3.4723) $$,
  'P0001', null, 'no check-in before the booking is paid');

-- ---------------------------------------------------------------- paid; today view
reset role;
update public.bookings set status = 'confirmed', confirmed_at = now() where id = (select id from s_bk);
set local role authenticated;
select results_eq($$ select paid, address, mobility_notes, emergency_contact_phone from public.my_shifts(now() - interval '1 day', now() + interval '10 days') $$,
  $$ values (true, '4 Admiralty Way, Lekki'::text, 'Uses a walking frame'::text, '+2348030000008'::text) $$,
  'once paid: address, notes and emergency contact');
select throws_ok($$ select public.check_in((select id from s_bk), (select start_at from public.bookings where id = (select id from s_bk)), 6.4474, 3.4723) $$,
  'P0001', null, 'too early to check in three days ahead');

-- Move the visit to now.
reset role;
update public.booking_requests set start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes' where id = (select id from s_req);
update public.bookings set start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes' where id = (select id from s_bk);
create temporary table s_slot on commit drop as select start_at as s from public.bookings where id = (select id from s_bk);
grant select on s_slot to authenticated, service_role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.check_in((select id from s_bk), (select s from s_slot), 6.4474, 3.4723) $$, 'P0002', null, 'another caregiver cannot check in');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
create temporary table s_visit on commit drop as select public.check_in((select id from s_bk), (select s from s_slot), 6.4480, 3.4723) as id;
grant select on s_visit to authenticated, service_role;
select results_eq($$ select check_in_at is not null, check_in_distance_m between 50 and 80 from public.visits where id = (select id from s_visit) $$,
  $$ values (true, true) $$, 'check-in records the time and how far from the home it was');
reset role;
select is((select status::text from public.bookings where id = (select id from s_bk)), 'in_progress', 'the booking is in progress');
set local role authenticated;
select throws_ok($$ select public.check_in((select id from s_bk), (select s from s_slot), null, null) $$, 'P0001', null, 'no second check-in');

-- ---------------------------------------------------------------- alerts
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f2","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.raise_alert((select id from s_bk), 'emergency', '') $$, 'P0002', null, 'a stranger cannot raise an alert');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.raise_alert((select id from s_bk), 'incident', '') $$, 'P0001', null, 'an incident needs a description');
select results_eq($$ select raised_by_role, emergency_contact_phone, coordinator_phone, emergency_number
                     from public.raise_alert((select id from s_bk), 'emergency', '', 6.4474, 3.4723) $$,
  $$ values ('caregiver'::text, '+2348030000008'::text, '+2348000000001'::text, '112'::text) $$,
  'the caregiver''s emergency button returns who to alert');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f1","role":"authenticated","aal":"aal1"}', true);
select results_eq($$ select raised_by_role from public.raise_alert((select id from s_bk), 'incident', 'Caregiver left the gate open') $$,
  $$ values ('family'::text) $$, 'the family can raise one too');
select throws_ok($$ select public.record_alerts((select id from public.issues limit 1), '[]') $$, '42501', null, 'users cannot edit the alert record');
reset role;
-- (distinct: the test shim's results_eq runs a query twice, so each alert above was raised twice)
select results_eq($$ select distinct type::text, severity::text from public.issues where booking_id = (select id from s_bk) order by 1 $$,
  $$ values ('emergency'::text, 'critical'::text), ('incident'::text, 'high'::text) $$, 'issues open with the right severity');
select ok(exists (select 1 from public.audit_log where entity = 'offers'), 'the coordinator''s offer change is audited');

-- ---------------------------------------------------------------- check-out
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.check_out_with_log((select id from s_visit), null, null, array['company','meals'], 'good', 'good', 'good', 'not_due', false, '', 'Lunch and a walk. All well, nothing to report.', '', false) $$, 'P0002', null, 'another caregiver cannot check out');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008c1","role":"authenticated","aal":"aal1"}', true);
select is(public.check_out_with_log((select id from s_visit), 6.4474, 3.4723, array['company','meals'], 'good', 'good', 'good', 'not_due', false, '', 'Lunch and a walk. All well, nothing to report.', '', false)::text, 'review_window',
  'checking out of the last visit opens the family''s review window');
reset role;
select ok((select review_window_ends_at > now() + interval '23 hours' from public.bookings where id = (select id from s_bk)), 'for 24 hours');

select * from finish();
rollback;
