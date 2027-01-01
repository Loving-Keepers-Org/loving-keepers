-- Request progress: "under review" once a coordinator starts, and questions to the family.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000ef1', 's.family@example.test',   '{"role":"family","full_name":"Ada Stage","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000ef2', 's.stranger@example.test', '{"role":"family","full_name":"Stranger Stage","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000ee1', 's.coord@example.test',    '{"role":"family","full_name":"Stage Coordinator"}'),
  ('00000000-0000-0000-0000-000000000ec1', 's.cg1@example.test',      '{"role":"caregiver","full_name":"Ngozi Stage"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000ee1';

create temporary table s_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ef1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ee1') as coord,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000ec1') as cg,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 4) as day;
grant select on s_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from s_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, application_submitted_at = now() - interval '30 days', paystack_subaccount_code = 'ACCT_' || left(c.id::text, 8), paystack_recipient_code = 'RCP_' || left(c.id::text, 8)
where c.id = (select cg from s_ids);
insert into public.caregiver_services (caregiver_id, service_code, status) select cg, 'companionship', 'approved' from s_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select cg, d, '07:00', '22:00' from s_ids, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-000000000ea9', fam, 'Mama Stage', 'older_adult', '4 Admiralty Way, Lekki', lekki, 'Chidi', '+2348030000013' from s_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-000000000ea9', 'recipient_consent', 'Mama Stage');
create temporary table s_req on commit drop as
select n, public.create_booking_request('00000000-0000-0000-0000-000000000ea9', 'companionship', 'companionship_daily', day + n, '09:00', null, null, '', '') as id
from s_ids, generate_series(1, 3) n;
grant select on s_req to authenticated, service_role;
reset role;

select is((select count(*)::int from public.booking_requests where id in (select id from s_req) and review_started_at is null), 3,
  'a new request is not yet under review');

-- ---------------------------------------------------------------- questions
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.ask_request_question((select id from s_req where n = 1), 'Can she climb stairs?') $$,
  '42501', null, 'a family cannot ask questions');
select throws_ok($$ select public.start_request_review((select id from s_req where n = 1)) $$,
  '42501', null, 'or mark a request under review');
select throws_ok($$ insert into public.request_questions (request_id, question) select id, 'Planted question' from s_req where n = 1 $$,
  '42501', null, 'or write questions directly');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1","role":"authenticated","aal":"aal2"}', true);
create temporary table s_q on commit drop as
select public.ask_request_question((select id from s_req where n = 1), 'Can she climb stairs on her own?') as id;
grant select on s_q to authenticated, service_role;
select ok((select review_started_at is not null and review_started_by = (select coord from s_ids) from public.booking_requests where id = (select id from s_req where n = 1)),
  'asking a question puts the request under review');
select throws_ok($$ select public.ask_request_question((select id from s_req where n = 1), 'And does she use a walker?') $$,
  'P0001', 'A question is already waiting for the family. Record their answer first', 'one open question at a time');
reset role;
select ok(exists (select 1 from public.notifications where template = 'request_info_needed' and profile_id = (select fam from s_ids)),
  'the family is told');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.request_questions $$, 'someone else cannot see the question');
select throws_ok($$ select public.answer_request_question((select id from s_q), 'Yes') $$, 'P0002', null, 'or answer it');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
select is((select question from public.request_questions where id = (select id from s_q)), 'Can she climb stairs on her own?', 'the family sees the question');
select throws_ok($$ select public.answer_request_question((select id from s_q), ' ') $$, 'P0001', 'Write your answer', 'an answer is needed');
select lives_ok($$ select public.answer_request_question((select id from s_q), 'Yes, slowly, holding the rail.') $$, 'the family answers');
select throws_ok($$ select public.answer_request_question((select id from s_q), 'Again') $$, 'P0001', null, 'a question is answered once');
reset role;
select results_eq($$ select answer, answered_by from public.request_questions where id = (select id from s_q) $$,
  $$ select 'Yes, slowly, holding the rail.'::text, fam from s_ids $$, 'the answer and who gave it are kept');
select ok(exists (select 1 from public.notifications where template = 'request_info_reply_staff' and dedupe_key like 'request_info_reply:' || (select id from s_q) || ':%'),
  'coordinators are told the family answered');

-- A coordinator records an answer the family gave by phone; no one is emailed about it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
create temporary table s_q2 on commit drop as
select public.ask_request_question((select id from s_req where n = 1), 'Does she use a walker?') as id;
grant select on s_q2 to authenticated, service_role;
select lives_ok($$ select public.answer_request_question((select id from s_q2), 'Yes, told me by phone') $$, 'staff record a phone answer');
reset role;
select ok(not exists (select 1 from public.notifications where dedupe_key like 'request_info_reply:' || (select id from s_q2) || ':%'),
  'and no one is emailed about it');

-- ---------------------------------------------------------------- other ways work starts
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select public.add_to_shortlist((select id from s_req where n = 2), (select cg from s_ids));
select public.review_booking_request((select id from s_req where n = 3), 'Checked the details with the family by phone');
reset role;
select ok((select review_started_at is not null from public.booking_requests where id = (select id from s_req where n = 2)),
  'shortlisting a caregiver puts the request under review');
select ok((select review_started_at = reviewed_at from public.booking_requests where id = (select id from s_req where n = 3)),
  'so does recording a review');

select * from finish();
rollback;
