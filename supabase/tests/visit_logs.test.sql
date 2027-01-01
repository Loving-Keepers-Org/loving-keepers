-- Visit logs (required at check-out) and structured incident reports.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000003f1', 'v.family@example.test',   '{"role":"family","full_name":"Adaeze Log","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000003f2', 'v.stranger@example.test', '{"role":"family","full_name":"Other Family","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000003e1', 'v.coord@example.test',    '{"role":"family","full_name":"Coordinator Log"}'),
  ('00000000-0000-0000-0000-0000000003c1', 'v.cg1@example.test', '{"role":"caregiver","full_name":"Bisi Log"}'),
  ('00000000-0000-0000-0000-0000000003c2', 'v.cg2@example.test', '{"role":"caregiver","full_name":"Tunde Log"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000003e1';

create temporary table v_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000003f1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000003e1') as coord,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000003c1') as cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000003c2') as cg2,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on v_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 15, home_area_id = (select lekki from v_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, paystack_subaccount_code = 'ACCT_bisi_log', paystack_recipient_code = 'RCP_bisi_log'
where c.id in ((select cg from v_ids), (select cg2 from v_ids));
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'companionship', 'approved' from public.caregivers where id in ((select cg from v_ids), (select cg2 from v_ids));
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select c, d, '07:00', '22:00' from (select cg as c from v_ids union all select cg2 from v_ids) x, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, lat, lng,
  emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000003a1', fam, 'Mama Log', 'older_adult', '4 Admiralty Way, Lekki', lekki, 6.4474, 3.4723,
  'Chidi', '+2348030000003' from v_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-0000000003a1', 'recipient_consent', 'Mama Log');
create temporary table v_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-0000000003a1', 'companionship', null, day, '09:00', 6, null, 'Company and lunch', '') as id from v_ids;
grant select on v_req to authenticated, service_role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003e1","role":"authenticated","aal":"aal2"}', true);
create temporary table v_sl on commit drop as select public.add_to_shortlist((select id from v_req), (select cg from v_ids)) as id;
grant select on v_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from v_sl), true);
select public.send_shortlist((select id from v_req), array[(select id from v_sl)]);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003f1","role":"authenticated","aal":"aal1"}', true);
create temporary table v_bk on commit drop as select public.choose_caregiver((select id from v_sl)) as id;
grant select on v_bk to authenticated, service_role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c1","role":"authenticated","aal":"aal1"}', true);
select public.respond_to_offer((select offer_id from public.my_offers() where status = 'sent'), true);

-- Paid, and the visit is now.
reset role;
update public.booking_requests set start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes' where id = (select id from v_req);
update public.bookings set status = 'confirmed', confirmed_at = now(), start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes'
where id = (select id from v_bk);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select distinct service_code from public.my_shifts(now() - interval '1 day', now() + interval '1 day')), 'companionship',
  'the today view says which service it is, for the right task list');
create temporary table v_visit on commit drop as
select public.check_in((select id from v_bk), (select start_at from public.bookings where id = (select id from v_bk)), 6.4474, 3.4723) as id;
grant select on v_visit to authenticated, service_role;

-- ---------------------------------------------------------------- check-out needs the log
select throws_ok($$ select public.check_out((select id from v_visit), null, null, 'All well') $$, 'P0001', null,
  'the old check-out without a log is refused');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array[]::text[], 'good', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0001', 'Tick at least one thing you did', 'at least one task');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'good', 'good', 'good', 'not_due',
  false, '', 'All well', '', false) $$, 'P0001', 'Write at least 30 characters about the visit', 'a real summary');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'good', 'good', 'good', 'not_due',
  true, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0001', 'Say what was different', 'a change needs details');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company', 'juggling'], 'good', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0001', 'Answer every question in the visit log', 'only known tasks');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'loads', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0001', 'Answer every question in the visit log', 'only known answers');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'good', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', true) $$, 'P0001', 'Fill in the incident report before you check out',
  'saying something went wrong needs an incident report first');
select throws_ok($$ insert into public.visit_logs (visit_id, booking_id, tasks, ate, drank, mood, medicine, changed, summary, had_incident)
  values ((select id from v_visit), (select id from v_bk), array['company'], 'good', 'good', 'good', 'not_due', false, 'Written straight into the table', false) $$,
  '42501', null, 'logs are written only through check-out');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c2","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'good', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0002', null, 'another caregiver cannot check out');

-- ---------------------------------------------------------------- incident reports
select throws_ok($$ select * from public.file_incident_report((select id from v_bk), null, 'fall', now(), 'Bathroom',
  'She slipped on the wet floor getting out of the shower', false, '', 'Helped her up and sat her down', '{}', '', 'low') $$,
  'P0002', null, 'another caregiver cannot file a report');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.file_incident_report((select id from v_bk), (select id from v_visit), 'fall', now(), 'Bathroom',
  'She slipped', false, '', 'Helped her up and sat her down', '{}', '', 'low') $$, 'P0001', 'Describe what happened in at least 30 characters', 'a real description');
select throws_ok($$ select * from public.file_incident_report((select id from v_bk), (select id from v_visit), 'fall', now() + interval '1 hour', 'Bathroom',
  'She slipped on the wet floor getting out of the shower', false, '', 'Helped her up and sat her down', '{}', '', 'low') $$,
  'P0001', 'The time it happened cannot be in the future', 'not in the future');
select throws_ok($$ select * from public.file_incident_report((select id from v_bk), (select id from v_visit), 'fall', now(), 'Bathroom',
  'She slipped on the wet floor getting out of the shower', true, '', 'Helped her up and sat her down', '{}', '', 'low') $$,
  'P0001', 'Say who was hurt and how', 'an injury needs details');
select throws_ok($$ select * from public.file_incident_report((select id from v_bk), (select id from v_visit), 'flood', now(), 'Bathroom',
  'She slipped on the wet floor getting out of the shower', false, '', 'Helped her up and sat her down', '{}', '', 'low') $$,
  'P0001', 'Answer every question in the incident report', 'only known kinds of incident');

create temporary table v_report on commit drop as
select * from public.file_incident_report((select id from v_bk), (select id from v_visit), 'fall', now() - interval '10 minutes', 'Bathroom',
  'She slipped on the wet floor getting out of the shower and sat down hard', true, 'Red mark on her left knee, no bleeding',
  'Helped her up, checked her over, called her son', array['family', 'family'], '', 'low', 6.4474, 3.4723);
grant select on v_report to authenticated, service_role;
select results_eq($$ select severity::text, raised_by_role, emergency_contact_phone from v_report $$,
  $$ values ('high'::text, 'caregiver'::text, '+2348030000003'::text) $$, 'an injury is always serious, and the emergency contact is returned');

reset role;
select results_eq($$ select i.type::text, i.severity::text, r.category, r.injured, r.told from public.issues i join public.incident_reports r on r.issue_id = i.id
                     where i.booking_id = (select id from v_bk) $$,
  $$ values ('incident'::text, 'high'::text, 'fall'::text, true, array['family']) $$, 'one incident issue with its report, people told without repeats');
select ok(exists (select 1 from public.notifications n where n.template = 'incident_reported' and n.profile_id = (select fam from v_ids)),
  'the family is told by message');
select is((select payload ->> 'serious' from public.notifications n where n.template = 'incident_reported' and n.profile_id = (select fam from v_ids) limit 1),
  'true', 'and that it is serious');

-- ---------------------------------------------------------------- check-out with the log
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(public.check_out_with_log((select id from v_visit), 6.4474, 3.4723, array['company', 'meals', 'company'], 'poor', 'good', 'okay', 'refused',
  false, 'ignored when nothing changed', 'Made lunch, she ate little. Short walk in the garden, then the fall in the bathroom (see report).',
  'Buy non-slip mat for the shower', true)::text, 'review_window', 'with the log and the report, check-out works');
select throws_ok($$ select public.check_out_with_log((select id from v_visit), null, null, array['company'], 'good', 'good', 'good', 'not_due',
  false, '', 'Lunch and a walk, she was cheerful all day', '', false) $$, 'P0001', 'You already checked out', 'only once');

reset role;
select results_eq($$ select tasks, ate, medicine, change_details, follow_up, needs_attention from public.visit_logs where visit_id = (select id from v_visit) $$,
  $$ values (array['company', 'meals'], 'poor'::text, 'refused'::text, ''::text, 'Buy non-slip mat for the shower'::text, true) $$,
  'the log is saved without repeats, and flagged for a coordinator');
select is((select caregiver_note from public.visits where id = (select id from v_visit)),
  'Made lunch, she ate little. Short walk in the garden, then the fall in the bathroom (see report).', 'the summary is the note in the family''s message');
select ok(exists (select 1 from public.notifications n where n.template = 'visit_log_flagged_staff' and n.profile_id = (select coord from v_ids)),
  'coordinators are emailed about a flagged log');

-- ---------------------------------------------------------------- who can read
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.visit_logs), 1, 'the family reads the visit log');
select is((select count(*)::int from public.incident_reports), 1, 'and the incident report');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003f2","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.visit_logs) + (select count(*)::int from public.incident_reports), 0, 'another family reads neither');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000003c2","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.visit_logs) + (select count(*)::int from public.incident_reports), 0, 'nor does another caregiver');

select * from finish();
rollback;
