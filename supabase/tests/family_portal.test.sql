-- Family portal: consent, care circle, server-side quotes and booking requests.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);
-- Requests here start sooner than the 72 hours reviewed care now needs (offer_rollover.test.sql covers that).
update public.settings set value = '24' where key = 'review_lead_time_hours';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000005f1', 'fam.one@example.test',     '{"role":"family","full_name":"Ada Okafor","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000005f2', 'fam.abroad@example.test',  '{"role":"family","full_name":"Chidi Eze","country":"GB"}'),
  ('00000000-0000-0000-0000-0000000005f3', 'sibling@example.test',     '{"role":"family","full_name":"Ngozi Okafor","country":"US"}'),
  ('00000000-0000-0000-0000-0000000005f4', 'stranger@example.test',    '{"role":"family","full_name":"Stranger","country":"NG"}');

create temporary table f_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000005f1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000005f2') as abroad,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000005f3') as sibling,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000005f4') as stranger,
  (select id from public.service_areas where active order by name limit 1) as area,
  ((now() at time zone 'Africa/Lagos')::date + 3) as start_day;
grant select on f_ids to authenticated;

-- ---------------------------------------------------------------- family one
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select lives_ok($$
  insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
  select '00000000-0000-0000-0000-0000000005a1', fam, 'Mama Okafor', 'older_adult', '12 Admiralty Way, Lekki', area, 'Emeka', '+2348030000001' from f_ids
$$, 'a family adds the person who needs care');
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000005a2', fam, 'Tobi', 'child', '12 Admiralty Way, Lekki', area, 'Emeka', '+2348030000001' from f_ids;

select throws_ok($$ select public.record_care_consent('00000000-0000-0000-0000-0000000005a2', 'recipient_consent', 'Tobi') $$,
  'P0001', null, 'a child cannot give their own consent');
select throws_ok($$ select public.record_care_consent('00000000-0000-0000-0000-0000000005a1', 'recipient_consent', '  ') $$,
  'P0001', null, 'consent needs the name of who gave it');
select lives_ok($$ select public.record_care_consent('00000000-0000-0000-0000-0000000005a1', 'recipient_consent', 'Mama Okafor') $$,
  'an adult gives their own consent');
select ok((select consent_recorded_at > now() - interval '1 minute' and consent_wording_version is not null
           from public.care_recipients where id = '00000000-0000-0000-0000-0000000005a1'),
  'consent time and wording version are recorded');
select is((select count(*)::int from public.consents where subject = 'recipient_care' and subject_id = '00000000-0000-0000-0000-0000000005a1'),
  1, 'a consent record is written');
update public.care_recipients set consent_by = 'Someone else' where id = '00000000-0000-0000-0000-0000000005a1';
select is((select consent_by from public.care_recipients where id = '00000000-0000-0000-0000-0000000005a1'), 'Mama Okafor',
  'a direct edit cannot change the consent');

-- Quotes: worked out on the server from the rate card.
select results_eq(
  $$ select service_kobo, fee_bps, fee_kobo, total_kobo from public.quote_request('companionship', null, 5) $$,
  $$ values (1000000::bigint, 300, 30000::bigint, 1030000::bigint) $$,
  '5 hours of companionship: ₦10,000 + 3% = ₦10,300');
select results_eq(
  $$ select service_kobo, dated_uplift_kobo from public.quote_request('companionship', 'companionship_daily', null, null, null, '2027-01-09') $$,
  $$ values (2160000::bigint, 360000::bigint) $$,
  'a quote for a Saturday includes the weekend rate');
select throws_ok($$ select * from public.quote_request('companionship', null, 4) $$, 'P0001', null, 'below the 5-hour minimum is refused');
select throws_ok($$ select * from public.quote_request('companionship', null, 5.5) $$, 'P0001', null, 'whole hours only');
select results_eq(
  $$ select service_kobo, fee_kobo, assessment_fee_kobo from public.quote_request('special_needs_companion', 'special_needs_companion_monthly', null, array[1,2,3,4,5], true) $$,
  $$ values (35000000::bigint, 1750000::bigint, 1000000::bigint) $$,
  'monthly special-needs: ₦350,000, 5% international fee and the assessment fee');
select throws_ok($$ select * from public.quote_request('childcare', 'companionship_daily', null) $$,
  'P0001', 'Choose a package', 'a plan for another service is refused');
select throws_ok($$ select * from public.quote_request('companionship', 'day_shift', null) $$,
  'P0001', 'Choose a package', 'the old any-service plans are switched off');
select throws_ok($$ select * from public.quote_request('childcare', 'childcare_weekly', null, array[1,2,3]) $$,
  'P0001', null, 'a weekly package needs the right number of days');
select throws_ok($$ select * from public.quote_request('childcare', 'childcare_weekly', null, array[1,1,2,3,4]) $$,
  'P0001', null, 'days cannot repeat');

-- Booking requests. Care is booked by the day, week or month, so hourly requests are refused.
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', null,
  (select start_day from f_ids), '09:00', 6, null, '', '') $$,
  'P0001', 'Choose daily, weekly or monthly care', 'an hourly request is refused while hourly bookings are off');
-- The rest of these tests build on hourly requests, so switch the setting back on.
reset role;
update public.settings set value = 'true' where key = 'hourly_bookings';
set local role authenticated;
select throws_ok($$ insert into public.booking_requests (family_profile_id, care_recipient_id, service_code, start_at, end_at, hours, quoted_service_kobo)
  select fam, '00000000-0000-0000-0000-0000000005a1', 'companionship', now() + interval '2 days', now() + interval '2 days 5 hours', 5, 1 from f_ids $$,
  '42501', null, 'a family cannot write a request (or its price) directly');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', null,
  (now() at time zone 'Africa/Lagos')::date, '23:59', 5, null, '', '') $$,
  'P0001', null, 'care starts at least 24 hours ahead');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a2', 'childcare', null,
  (select start_day from f_ids), '09:00', 5, null, '', '') $$,
  'P0001', null, 'no request without recorded consent');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'special_needs_companion', null,
  (select start_day from f_ids), '09:00', 5, null, '', '') $$,
  'P0001', null, 'special-needs care needs the passport first');

create temporary table f_req (id uuid) on commit drop;
grant insert, select on f_req to authenticated;
insert into f_req select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', null,
  (select start_day from f_ids), '09:00', 6, null, 'Company and lunch', 'She likes the radio');
select results_eq(
  $$ select r.quoted_service_kobo, r.hours, r.area_id = (select area from f_ids), r.end_at - r.start_at, r.status::text,
            (r.start_at at time zone 'Africa/Lagos')::time
     from public.booking_requests r join f_req on f_req.id = r.id $$,
  $$ values (1200000::bigint, 6::numeric, true, interval '6 hours', 'requested', '09:00'::time) $$,
  'the request stores the server price, the area and Lagos time');

insert into public.support_passports (care_recipient_id, communication) values ('00000000-0000-0000-0000-0000000005a1', 'Speaks Igbo and English');
select lives_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'special_needs_companion', 'special_needs_companion_monthly',
  (select start_day from f_ids), '08:00', null, array[1,2,3,4,5], '', '') $$, 'with a passport, special-needs care can be requested');
reset role; -- the expected holiday extra comes from a private function
select ok((select schedule_rule -> 'weekdays' = '[1,2,3,4,5]'::jsonb
                   and quoted_service_kobo = 35000000 + private.dated_uplift(35000000, 'monthly', (select start_day from f_ids), array[1,2,3,4,5])
           from public.booking_requests where package_code = 'special_needs_companion_monthly'),
  'a monthly request keeps its weekly pattern and its price (plus any public holiday in its month)');
set local role authenticated;

-- Booking form fields: contact method, the help needed, and the accepted confirmation.
select ok((select contact_method = 'phone' and care_needs = '{}' and terms_accepted_at is null
           from public.booking_requests where id = (select id from f_req)),
  'without the new details a request defaults to a phone call, no needs ticked and no confirmation stamp');
create temporary table f_req_details (id uuid) on commit drop;
grant insert, select on f_req_details to authenticated;
insert into f_req_details select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', 'companionship_daily',
  (select start_day from f_ids), '09:00', null, null, '', '', 'whatsapp', array['training', 'mobility', 'mobility'], true);
select ok((select contact_method = 'whatsapp' and care_needs = array['mobility', 'training'] and terms_accepted_at is not null
           from public.booking_requests where package_code = 'companionship_daily'),
  'the contact method, the needs (sorted, once each) and the confirmation time are stored');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', 'companionship_daily',
  (select start_day from f_ids), '09:00', null, null, '', '', 'carrier pigeon', null, true) $$,
  'P0001', 'Choose how we should contact you', 'an unknown contact method is refused');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', 'companionship_daily',
  (select start_day from f_ids), '09:00', null, null, '', '', 'email', array['nursing'], true) $$,
  'P0001', 'Choose the help they need from the list', 'needs outside the list are refused');

-- Care circle.
select throws_ok($$ select public.invite_care_contact('00000000-0000-0000-0000-0000000005a2', 'sibling@example.test', null, false) $$,
  'P0001', null, 'no care circle without recorded consent');
select throws_ok($$ insert into public.authorised_contacts (family_profile_id, care_recipient_id, contact_profile_id)
  select fam, '00000000-0000-0000-0000-0000000005a1', stranger from f_ids $$,
  '42501', null, 'care circle members cannot be added directly');
create temporary table f_contact (id uuid) on commit drop;
grant insert, select on f_contact to authenticated;
insert into f_contact select public.invite_care_contact('00000000-0000-0000-0000-0000000005a1', 'Sibling@Example.test', null, false);
select ok((select contact_profile_id = (select sibling from f_ids) from public.authorised_contacts where id = (select id from f_contact)),
  'an existing account is linked by email');
select throws_ok($$ select public.invite_care_contact('00000000-0000-0000-0000-0000000005a1', 'sibling@example.test', null, false) $$,
  'P0001', null, 'the same person cannot be invited twice');
select throws_ok($$ update public.authorised_contacts set contact_profile_id = (select stranger from f_ids) $$,
  '42501', null, 'a family cannot point a member row at someone else');
select lives_ok($$ select public.invite_care_contact('00000000-0000-0000-0000-0000000005a1', 'not.yet@example.test', null, false) $$,
  'someone without an account can be invited by email');
reset role;

-- The invited person signs up later and is linked.
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000005f5', 'not.yet@example.test', '{"role":"family","full_name":"Later Person"}');
select ok((select contact_profile_id is not null from public.authorised_contacts where invite_email = 'not.yet@example.test'),
  'an invitation is linked when that person signs up');

-- ---------------------------------------------------------------- the sibling (care circle member)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005f3","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select recipient_name, family_name, accepted_at is null from public.my_care_circles() $$,
  $$ values ('Mama Okafor'::text, 'Ada Okafor'::text, true) $$, 'a member sees the circle they were invited to');
select is((select count(*)::int from public.care_recipients), 0, 'a member never reads the recipient record');
select lives_ok($$ select public.accept_care_circle((select id from f_contact)) $$, 'a member accepts the invitation');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-0000000005a1', 'companionship', null,
  (select start_day from f_ids), '09:00', 5, null, '', '') $$, '42501', null, 'a view-only member cannot request care');
reset role;

-- ---------------------------------------------------------------- a stranger
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005f4","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.booking_requests), 0, 'another family cannot see the requests');
select throws_ok($$ select public.cancel_booking_request((select id from f_req)) $$, 'P0002', null, 'another family cannot cancel them');
reset role;

-- ---------------------------------------------------------------- family one again
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000005f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.cancel_booking_request((select id from f_req));
select is((select status::text from public.booking_requests where id = (select id from f_req)), 'cancelled', 'the family cancels its request');
select throws_ok($$ select public.cancel_booking_request((select id from f_req)) $$, 'P0001', null, 'a cancelled request stays cancelled');
reset role;

select * from finish();
rollback;
