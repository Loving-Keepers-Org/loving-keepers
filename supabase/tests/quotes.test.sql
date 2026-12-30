-- Custom quotes: staff price care that does not fit the plans; the family accepts or declines.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000df1', 'q.family@example.test',   '{"role":"family","full_name":"Ada Quote","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000df2', 'q.stranger@example.test', '{"role":"family","full_name":"Stranger Quote","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000de1', 'q.admin@example.test',    '{"role":"family","full_name":"Quote Admin"}'),
  ('00000000-0000-0000-0000-000000000de2', 'q.coord@example.test',    '{"role":"family","full_name":"Quote Coordinator"}'),
  ('00000000-0000-0000-0000-000000000dc1', 'q.cg1@example.test',      '{"role":"caregiver","full_name":"Ngozi Quote"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000de1';
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-000000000de2';

create temporary table q_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000df1') as fam,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000dc1') as cg,
  (select id from public.service_areas where name = 'Lekki and Victoria Island') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 4) as day;
grant select on q_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from q_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, application_submitted_at = now() - interval '30 days', paystack_subaccount_code = 'ACCT_' || left(c.id::text, 8)
where c.id = (select cg from q_ids);
insert into public.caregiver_services (caregiver_id, service_code, status) select cg, 'companionship', 'approved' from q_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select cg, d, '07:00', '22:00' from q_ids, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-000000000da9', fam, 'Mama Quote', 'older_adult', '4 Admiralty Way, Lekki', lekki, 'Chidi', '+2348030000012' from q_ids;

-- ---------------------------------------------------------------- staff write and send
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select lives_ok($$
  insert into public.quotes (id, email, full_name, service_code, title, description, start_date, end_date, start_time, hours_per_day, price_kobo, commission_bps, expires_on)
  select '00000000-0000-0000-0000-00000000d001', 'Q.Family@example.test', 'Ada Quote', 'companionship', 'A week of day care after a hospital stay',
         'Ten hours a day for seven days.', day, day + 6, '09:00', 10, 15000000, 2500, day - 1 from q_ids
$$, 'an admin writes a draft quote');
insert into public.quotes (id, email, full_name, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on)
select '00000000-0000-0000-0000-00000000d002', 'q.family@example.test', 'Ada Quote', 'companionship', 'Two Saturdays', day, day + 13, '10:00', 6, 4000000, day from q_ids;
insert into public.quotes (id, email, full_name, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on)
select '00000000-0000-0000-0000-00000000d003', 'q.family@example.test', 'Ada Quote', 'companionship', 'One long day', day, day, '08:00', 12, 3000000, day from q_ids;
select throws_ok($$ insert into public.quotes (email, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on, status)
  select 'x@example.test', 'companionship', 'Sneaky', day, day, '09:00', 5, 100, day, 'sent' from q_ids $$,
  '42501', null, 'a quote cannot be written as already sent');

update public.quotes set expires_on = start_date + 1 where id = '00000000-0000-0000-0000-00000000d002';
select throws_ok($$ select public.send_quote('00000000-0000-0000-0000-00000000d002') $$,
  'P0001', 'The quote must expire on or before the day care starts', 'a quote must expire before care starts');
update public.quotes set expires_on = start_date, weekdays = '{6}' where id = '00000000-0000-0000-0000-00000000d002';
update public.quotes set end_date = start_date + 1, weekdays = array[(extract(dow from start_date + 3))::integer]
where id = '00000000-0000-0000-0000-00000000d003';
select throws_ok($$ select public.send_quote('00000000-0000-0000-0000-00000000d003') $$,
  'P0001', null, 'a schedule with no care days cannot be sent');
update public.quotes set end_date = start_date, weekdays = '{0,1,2,3,4,5,6}' where id = '00000000-0000-0000-0000-00000000d003';

select lives_ok($$ select public.send_quote('00000000-0000-0000-0000-00000000d001') $$, 'the admin sends the quote');
select public.send_quote('00000000-0000-0000-0000-00000000d002');
select public.send_quote('00000000-0000-0000-0000-00000000d003');
select is((select status::text from public.quotes where id = '00000000-0000-0000-0000-00000000d001'), 'sent', 'it is marked sent');
select is_empty($$ update public.quotes set price_kobo = 1 where id = '00000000-0000-0000-0000-00000000d001' returning id $$,
  'a sent quote cannot be changed');
reset role;
select results_eq(
  $$ select template, to_address, (payload ->> 'price_kobo')::bigint from public.notifications
     where dedupe_key like 'quote_sent:00000000-0000-0000-0000-00000000d001:%' $$,
  $$ values ('quote_sent'::text, 'q.family@example.test'::text, 15000000::bigint) $$,
  'the family is emailed the quote');

-- ---------------------------------------------------------------- coordinators
-- Quotes are for admins only.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de2","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is_empty($$ select id from public.quotes $$, 'coordinators cannot see quotes');
select throws_ok($$ insert into public.quotes (email, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on)
  select 'x@example.test', 'companionship', 'Coordinator quote', day, day, '09:00', 5, 100, day from q_ids $$,
  '42501', null, 'or write them');
select throws_ok($$ select public.send_quote('00000000-0000-0000-0000-00000000d001') $$, '42501', null, 'or send them');
reset role;

-- ---------------------------------------------------------------- who can see it
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.quotes $$, 'someone else cannot see the quote');
select throws_ok($$ select public.decline_quote('00000000-0000-0000-0000-00000000d001') $$, 'P0002', null, 'or answer it');
select throws_ok($$ select public.withdraw_quote('00000000-0000-0000-0000-00000000d001') $$, '42501', null, 'or withdraw it');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.quotes), 3, 'the family sees the quotes sent to their email, whatever its case');
select throws_ok($$ insert into public.quotes (email, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on)
  select 'q.family@example.test', 'companionship', 'Mine', day, day, '09:00', 5, 100, day from q_ids $$,
  '42501', null, 'families cannot write quotes');

-- ---------------------------------------------------------------- accepting
select throws_ok($$ select public.accept_quote('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000da9', true) $$,
  'P0001', null, 'consent must be recorded first, as for any request');
select public.record_care_consent('00000000-0000-0000-0000-000000000da9', 'recipient_consent', 'Mama Quote');
select throws_ok($$ select public.accept_quote('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000da9', false) $$,
  'P0001', 'Confirm that you agree to the terms', 'the family must agree to the terms');
create temporary table q_req on commit drop as
select public.accept_quote('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000da9', true) as id;
grant select on q_req to authenticated, service_role;
select results_eq(
  $$ select r.quoted_service_kobo, r.package_code, r.hours, r.status::text, r.quote_id
     from public.booking_requests r where r.id = (select id from q_req) $$,
  $$ values (15000000::bigint, null::text, 10::numeric, 'requested'::text, '00000000-0000-0000-0000-00000000d001'::uuid) $$,
  'accepting makes a care request at the quoted price');
select results_eq(
  $$ select status::text, request_id from public.quotes where id = '00000000-0000-0000-0000-00000000d001' $$,
  $$ select 'accepted'::text, id from q_req $$,
  'the quote is marked accepted and linked to the request');
select throws_ok($$ select public.accept_quote('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000da9', true) $$,
  'P0001', 'You have already accepted this quote', 'a quote is accepted once');
reset role;
select is((select count(*)::int from private.request_slots((select id from q_req))), 7, 'the request has a visit on each of the 7 days');
select is((select (min(slot_end) - min(slot_start)) from private.request_slots((select id from q_req))), interval '10 hours', 'each visit is 10 hours');

-- A single-day quote is one visit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temporary table q_req3 on commit drop as
select public.accept_quote('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-000000000da9', true) as id;
grant select on q_req3 to authenticated, service_role;
reset role;
select results_eq($$ select slot_end - slot_start from private.request_slots((select id from q_req3)) $$,
  $$ values (interval '12 hours') $$, 'a one-day quote is one 12-hour visit');

-- The quote's commission is used when the family chooses a caregiver.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
create temporary table q_sl on commit drop as select public.add_to_shortlist((select id from q_req), (select cg from q_ids)) as id;
grant select on q_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from q_sl), true);
select public.send_shortlist((select id from q_req), array[(select id from q_sl)]);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
create temporary table q_bk on commit drop as select public.choose_caregiver((select id from q_sl)) as id;
grant select on q_bk to authenticated, service_role;
reset role;
select results_eq(
  $$ select service_kobo, commission_bps, commission_kobo, caregiver_net_kobo from public.bookings where id = (select id from q_bk) $$,
  $$ values (15000000::bigint, 2500, 3750000::bigint, 11250000::bigint) $$,
  'the booking uses the quoted price and the quote''s 25% commission');

-- ---------------------------------------------------------------- declining, expiry, withdrawing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok($$ select public.decline_quote('00000000-0000-0000-0000-00000000d002', 'We found care nearer home') $$, 'the family declines a quote');
reset role;
select results_eq($$ select status::text, decline_reason from public.quotes where id = '00000000-0000-0000-0000-00000000d002' $$,
  $$ values ('declined'::text, 'We found care nearer home'::text) $$, 'the decline and reason are kept');
select ok(exists (select 1 from public.notifications where template = 'quote_declined_staff' and dedupe_key like 'quote_declined:00000000-0000-0000-0000-00000000d002:%'),
  'admins are told');
select is_empty($$ select n.id from public.notifications n join public.profiles p on p.id = n.profile_id
  where n.template = 'quote_declined_staff' and p.role <> 'admin' $$, 'coordinators are not');

-- An expired quote cannot be accepted.
insert into public.quotes (id, email, service_code, title, start_date, end_date, start_time, hours_per_day, price_kobo, expires_on, status, sent_at)
select '00000000-0000-0000-0000-00000000d004', 'q.family@example.test', 'companionship', 'Old quote', day, day, '09:00', 6, 2000000,
       (now() at time zone 'Africa/Lagos')::date - 1, 'sent', now() - interval '3 days' from q_ids;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.accept_quote('00000000-0000-0000-0000-00000000d004', '00000000-0000-0000-0000-000000000da9', true) $$,
  'P0001', 'This quote has expired. Contact us for a new one', 'an expired quote cannot be accepted');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de1","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$ select public.withdraw_quote('00000000-0000-0000-0000-00000000d004') $$, 'an admin withdraws an unanswered quote');
select throws_ok($$ select public.withdraw_quote('00000000-0000-0000-0000-00000000d002') $$, 'P0001', null, 'but not one the family answered');
reset role;

select * from finish();
rollback;
