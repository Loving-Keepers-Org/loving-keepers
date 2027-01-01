-- Admin console: validated settings, the issues log, replacing a caregiver, and the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
update public.settings set value = '"split_at_payment"' where key = 'payment_mode';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000bf1', 'k.family@example.test', '{"role":"family","full_name":"Ada Okafor","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000be1', 'k.coord@example.test',  '{"role":"family","full_name":"Coordinator Console"}'),
  ('00000000-0000-0000-0000-000000000ba1', 'k.admin@example.test',  '{"role":"family","full_name":"Admin Console"}'),
  ('00000000-0000-0000-0000-000000000bc1', 'k.cg1@example.test', '{"role":"caregiver","full_name":"Ngozi First"}'),
  ('00000000-0000-0000-0000-000000000bc2', 'k.cg2@example.test', '{"role":"caregiver","full_name":"Bisi Second"}'),
  ('00000000-0000-0000-0000-000000000bc3', 'k.cg3@example.test', '{"role":"caregiver","full_name":"Tolu Elsewhere"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000be1';
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000ba1';

create temporary table k_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000bf1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000be1') as coord,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000bc1') as cg1,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000bc2') as cg2,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000bc3') as cg3,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 4) as day;
grant select on k_ids to authenticated, service_role;

-- Two suitable caregivers in Lekki; the third does not offer the service.
update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from k_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, application_submitted_at = now() - interval '30 days', paystack_subaccount_code = 'ACCT_' || left(c.id::text, 8), paystack_recipient_code = 'RCP_' || left(c.id::text, 8)
where c.id in (select cg1 from k_ids union all select cg2 from k_ids union all select cg3 from k_ids);
insert into public.caregiver_services (caregiver_id, service_code, status)
select c, 'companionship', 'approved' from k_ids, unnest(array[cg1, cg2]) c;
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select c, d, '07:00', '22:00' from k_ids, unnest(array[cg1, cg2, cg3]) c, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-000000000ba9', fam, 'Mama Okafor', 'older_adult', '4 Admiralty Way, Lekki', lekki, 'Chidi', '+2348030000011' from k_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000bf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-000000000ba9', 'recipient_consent', 'Mama Okafor');
create temporary table k_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-000000000ba9', 'companionship', null, day, '09:00', 6, null, '', '') as id from k_ids;
grant select on k_req to authenticated, service_role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000be1","role":"authenticated","aal":"aal2"}', true);
create temporary table k_sl on commit drop as select public.add_to_shortlist((select id from k_req), (select cg1 from k_ids)) as id;
grant select on k_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from k_sl), true);
select public.send_shortlist((select id from k_req), array[(select id from k_sl)]);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000bf1","role":"authenticated","aal":"aal1"}', true);
create temporary table k_bk on commit drop as select public.choose_caregiver((select id from k_sl)) as id;
grant select on k_bk to authenticated, service_role;
reset role;

-- ---------------------------------------------------------------- settings validation
-- Every staff member is an admin: the old coordinator role cannot be given. Admins change
-- settings, and the database checks each value.
select set_config('request.jwt.claims', '', true);
select throws_ok($$ update public.profiles set role = 'coordinator'::public.user_role where user_id = '00000000-0000-0000-0000-000000000be1' $$,
  '23514', null, 'the old coordinator role cannot be given');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ba1","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$ update public.settings set value = '6' where key = 'min_hours' $$, 'an admin changes the minimum hours');
reset role;
select results_eq($$ select value::text, updated_by = (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ba1')
                    from public.settings where key = 'min_hours' $$,
  $$ values ('6'::text, true) $$, 'the change records who made it');
select ok(exists (select 1 from public.audit_log where entity = 'settings' and after ->> 'key' = 'min_hours'), 'and is in the audit log');
set local role authenticated;
select throws_ok($$ update public.settings set value = '0' where key = 'min_hours' $$, 'P0001', 'Between 1 and 24 hours', 'zero minimum hours is refused');
select throws_ok($$ update public.settings set value = '4.5' where key = 'min_hours' $$, 'P0001', null, 'and fractions');
select throws_ok($$ update public.settings set value = '"6"' where key = 'min_hours' $$, 'P0001', null, 'and text');
select throws_ok($$ update public.settings set value = '"escrow"' where key = 'payment_mode' $$, 'P0001',
  'Payment mode must be split_at_payment or hold_and_release', 'only the two payment modes are allowed');
select throws_ok($$ update public.settings set value = '{"hourly": 6000, "shift": 2000, "weekly": 2000, "monthly": 1500}' where key = 'commission_bps' $$,
  'P0001', null, 'commission above 50% is refused');
select throws_ok($$ update public.settings set value = '{"hourly": 2500, "shift": 2000, "weekly": 2000}' where key = 'commission_bps' $$,
  'P0001', null, 'a missing commission is refused');
select throws_ok($$ update public.settings set value = '{"local": 500}' where key = 'family_fee_bps' $$, 'P0001', null, 'both family fees are needed');
select throws_ok($$ update public.settings set value = '"0803-ABC"' where key = 'coordinator_phone' $$, 'P0001', null, 'a bad phone number is refused');
select lives_ok($$ update public.settings set value = '"+2348012345678"' where key = 'coordinator_phone' $$, 'a good one is kept');
select throws_ok($$ update public.settings set value = '"http://lovingkeepers.com/x"' where key = 'app_base_url' $$, 'P0001', null, 'the site address must be https with no path');
select throws_ok($$ update public.settings set value = '{"family":[{"min_hours_before":24,"caregiver_share_bps":0},{"min_hours_before":0,"caregiver_share_bps":0},{"min_hours_before":24,"caregiver_share_bps":2000}]}' where key = 'cancellation_rules' $$,
  'P0001', 'Two rules have the same number of hours', 'cancellation rules cannot repeat hours');
select throws_ok($$ update public.settings set value = '{"family":[{"min_hours_before":24,"caregiver_share_bps":5000},{"min_hours_before":0,"caregiver_share_bps":2000}]}' where key = 'cancellation_rules' $$,
  'P0001', 'A later cancellation cannot give the caregiver less than an earlier one', 'a later cancellation cannot pay the caregiver less');
select throws_ok($$ update public.settings set value = '{"family":[{"min_hours_before":24,"caregiver_share_bps":0},{"min_hours_before":2,"caregiver_share_bps":5000}]}' where key = 'cancellation_rules' $$,
  'P0001', 'Include a rule for 0 hours (late cancellations and no-shows)', 'a 0-hour rule is required');
select lives_ok($$ update public.settings set value = '{"family":[{"min_hours_before":2,"caregiver_share_bps":5000},{"min_hours_before":48,"caregiver_share_bps":0},{"min_hours_before":0,"caregiver_share_bps":10000}]}' where key = 'cancellation_rules' $$,
  'rules in any order that pay more the later it gets are kept');
reset role;

-- ---------------------------------------------------------------- issues log
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000bf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.log_issue((select id from k_bk), 'complaint', 'medium', 'Families cannot use the staff log') $$, '42501', null, 'families cannot log staff issues');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000be1","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ select public.log_issue((select id from k_bk), 'dispute', 'medium', 'Phoned in about the hours', 0) $$, 'P0001', 'Enter the disputed amount', 'a dispute needs an amount');
create temporary table k_iss on commit drop as
select public.log_issue((select id from k_bk), 'complaint', 'low', 'Family phoned: caregiver arrived late on day one') as id;
reset role;
grant select on k_iss to authenticated, service_role;
select results_eq($$ select owner_id = (select coord from k_ids), type::text, severity::text from public.issues where id = (select id from k_iss) $$,
  $$ values (true, 'complaint'::text, 'low'::text) $$, 'a logged issue belongs to the coordinator who logged it');

set local role authenticated;
select throws_ok($$ select public.update_issue((select id from k_iss), p_owner_id => (select fam from k_ids)) $$, 'P0001', 'The owner must be a coordinator or admin', 'a family member cannot own an issue');
select lives_ok($$ select public.update_issue((select id from k_iss), null, 'high', true, 'Called the caregiver, waiting to hear back') $$, 'the coordinator raises severity and adds a note');
select lives_ok($$ select public.update_issue((select id from k_iss), p_note => 'Caregiver says traffic on the bridge') $$, 'and a second note');
reset role;
select results_eq($$ select severity::text, status::text, (length(notes) - length(replace(notes, 'Coordinator Console: ', ''))) / length('Coordinator Console: '),
                    notes like '%waiting to hear back%traffic on the bridge%' from public.issues where id = (select id from k_iss) $$,
  $$ values ('high'::text, 'investigating'::text, 2, true) $$, 'notes are added in order with who wrote them');
update public.issues set status = 'resolved', outcome = 'Apologised', closed_at = now() where id = (select id from k_iss);
set local role authenticated;
select throws_ok($$ select public.update_issue((select id from k_iss), null, 'low') $$, 'P0001', 'This issue is closed. Add a note instead', 'a closed issue cannot be changed');
select lives_ok($$ select public.update_issue((select id from k_iss), p_note => 'Family happy with the outcome') $$, 'but can take a note');
reset role;

-- ---------------------------------------------------------------- replacing the caregiver
update public.settings set value = '{"strikes_to_suspend": 1, "window_days": 90}' where key = 'reliability';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000be1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.replace_caregiver((select id from k_bk), (select cg3 from k_ids), 'Caregiver is unwell') $$,
  'P0001', 'That caregiver is not available or not suitable for every visit', 'a caregiver without the service is refused');
select throws_ok($$ select public.replace_caregiver((select id from k_bk), (select cg2 from k_ids), 'no') $$, 'P0001', 'Write the reason', 'a reason is needed');

-- Paid in split mode, then the first caregiver drops out.
reset role;
update public.offers set status = 'accepted', responded_at = now() where booking_id = (select id from k_bk);
update public.bookings set status = 'confirmed', confirmed_at = now() where id = (select id from k_bk);
insert into public.payouts (booking_id, caregiver_id, amount_kobo) select id, (select cg1 from k_ids), 960000 from k_bk;
set local role authenticated;
create temporary table k_new on commit drop as
select public.replace_caregiver((select id from k_bk), (select cg2 from k_ids), 'Caregiver cancelled two days before', true) as id;
reset role;
select results_eq($$ select caregiver_id = (select cg2 from k_ids), status::text from public.bookings where id = (select id from k_bk) $$,
  $$ values (true, 'confirmed'::text) $$, 'the booking has the new caregiver and stays confirmed');
select results_eq($$ select caregiver_id = (select cg1 from k_ids), status::text from public.offers where booking_id = (select id from k_bk) order by created_at, caregiver_id = (select cg2 from k_ids) $$,
  $$ values (true, 'expired'::text), (false, 'sent'::text) $$, 'the old offer is closed and the new caregiver gets one');
select is((select caregiver_id = (select cg2 from k_ids) from public.payouts where booking_id = (select id from k_bk)), true, 'the payout moves to the new caregiver');
select results_eq($$ select c.reliability_strikes, c.status::text from public.caregivers c where c.id = (select cg1 from k_ids) $$,
  $$ values (1, 'suspended'::text) $$, 'the first caregiver gets a strike and, at the limit, is suspended');
select is((select count(*)::int from public.reconciliation_flags where kind = 'replacement_after_split' and booking_id = (select id from k_bk)), 1,
  'money already split to the first caregiver is flagged');
select ok(exists (select 1 from public.audit_log where entity = 'bookings' and entity_id = (select id from k_bk)
                  and before ->> 'caregiver_id' = (select cg1::text from k_ids) and after ->> 'caregiver_id' = (select cg2::text from k_ids)),
  'the swap is in the audit log');

-- ---------------------------------------------------------------- audit log is admins only
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000bf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.audit_log), 0, 'families cannot read the audit log');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ba1","role":"authenticated","aal":"aal2"}', true);
select ok((select count(*) from public.audit_log) > 0, 'admins can');
reset role;

select * from finish();
rollback;
