-- Hardening: rate limits only the server can count, and admin-only data export and removal.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000ef1', 'h.family@example.test', '{"role":"family","full_name":"Halima Danjuma","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000ee1', 'h.coord@example.test',  '{"role":"family","full_name":"Coord Hard"}'),
  ('00000000-0000-0000-0000-000000000ea1', 'h.admin@example.test',  '{"role":"family","full_name":"Admin Hard"}'),
  ('00000000-0000-0000-0000-000000000ec1', 'h.cg@example.test',     '{"role":"caregiver","full_name":"Grace Hard"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000ee1';
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000ea1';

create temporary table h_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ef1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ea1') as adm,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000ec1') as cg,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 5) as day;
grant select on h_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from h_ids), age_groups = '{adult,older_adult}',
  years_experience = 2, paystack_subaccount_code = 'ACCT_hard', paystack_recipient_code = 'RCP_hard', application_submitted_at = now(), photo_path = c.id::text || '/me.jpg', bio = 'Kind and patient'
where c.id = (select cg from h_ids);
insert into public.caregiver_services (caregiver_id, service_code, status) select cg, 'companionship', 'approved' from h_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time) select cg, d, '07:00', '22:00' from h_ids, generate_series(0, 6) d;
insert into public.caregiver_documents (caregiver_id, type, storage_path) select cg, 'id', cg::text || '/id/a.pdf' from h_ids;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone, health_notes)
select '00000000-0000-0000-0000-000000000ea9', fam, 'Mama Danjuma', 'older_adult', '9 Admiralty Way, Lekki', lekki, 'Sani', '+2348030000077', 'Diabetic, low sugar diet' from h_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-000000000ea9', 'recipient_consent', 'Mama Danjuma');
create temporary table h_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-000000000ea9', 'companionship', null, day, '09:00', 6, null, '', 'Gate code 1234') as id from h_ids;
grant select on h_req to authenticated, service_role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ee1","role":"authenticated","aal":"aal2"}', true);
create temporary table h_sl on commit drop as select public.add_to_shortlist((select id from h_req), (select cg from h_ids)) as id;
grant select on h_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from h_sl), true);
select public.send_shortlist((select id from h_req), array[(select id from h_sl)]);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
create temporary table h_bk on commit drop as select public.choose_caregiver((select id from h_sl)) as id;
grant select on h_bk to authenticated, service_role;

-- ---------------------------------------------------------------- rate limits
select throws_ok($$ select * from public.rate_limit_hit('log_in', repeat('a', 64), 3, 60) $$, '42501', null, 'signed-in people cannot touch rate limits');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((select allowed from public.rate_limit_hit('log_in', repeat('b', 64), 2, 600)), true, 'first try allowed');
select is((select allowed from public.rate_limit_hit('log_in', repeat('b', 64), 2, 600)), true, 'second try allowed');
create temporary table h_rl on commit drop as select * from public.rate_limit_hit('log_in', repeat('b', 64), 2, 600);
select ok((select not allowed and retry_after_seconds between 1 and 600 from h_rl), 'third try refused, with how long to wait');
select is((select allowed from public.rate_limit_hit('log_in', repeat('c', 64), 2, 600)), true, 'another key is counted separately');
select is((select allowed from public.rate_limit_hit('sign_up', repeat('b', 64), 2, 600)), true, 'and another bucket');
select throws_ok($$ select * from public.rate_limit_hit('log_in', 'short', 2, 600) $$, '22023', null, 'raw values are refused, only hashes');
reset role;

-- ---------------------------------------------------------------- export
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ef1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.export_person((select fam from h_ids)) $$, '42501', null, 'families cannot export people''s data');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ea1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.export_person((select fam from h_ids)) $$, '42501', null, 'admins need two-step sign-in');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ea1","role":"authenticated","aal":"aal2"}', true);
create temporary table h_exp on commit drop as select public.export_person((select fam from h_ids)) as j;
select is((select j #>> '{care_recipients,0,name}' from h_exp), 'Mama Danjuma', 'the export has the family''s recipients');
select is((select jsonb_array_length(j -> 'bookings') from h_exp), 1, 'and bookings');
select ok((select (j -> 'profile') ? 'user_id' = false from h_exp), 'without internal sign-in ids');
create temporary table h_cexp on commit drop as select public.export_person((select p.id from public.profiles p join public.caregivers c on c.profile_id = p.id where c.id = (select cg from h_ids))) as j;
select ok((select (j #> '{caregiver,documents,0}') ? 'storage_path' = false and j #>> '{caregiver,application,bio}' = 'Kind and patient' from h_cexp), 'a caregiver''s export lists documents without file paths');

-- ---------------------------------------------------------------- anonymise
select throws_ok($$ select * from public.anonymise_person((select fam from h_ids), 'Request by email 16 Dec') $$, 'P0001',
  'This person has bookings that are not finished. Cancel or complete them first', 'refused while a booking is open');
reset role;
update public.bookings set status = 'cancelled', cancelled_at = now() where id = (select id from h_bk);
set local role authenticated;
select throws_ok($$ select * from public.anonymise_person((select adm from h_ids), 'Testing myself') $$, 'P0001', null, 'admins cannot remove themselves here');
create temporary table h_anon on commit drop as
select * from public.anonymise_person((select p.id from public.profiles p join public.caregivers c on c.profile_id = p.id where c.id = (select cg from h_ids)), 'Request by email 16 Dec');
select is((select count(*)::int from h_anon where bucket is not null), 2, 'removing a caregiver returns their document and photo to delete');
create temporary table h_anon2 on commit drop as select * from public.anonymise_person((select fam from h_ids), 'Request by email 16 Dec');
reset role;
select results_eq($$ select p.full_name, p.email is null, p.status::text, r.name, r.address, r.health_notes, br.notes
                    from public.profiles p join public.care_recipients r on r.family_profile_id = p.id join public.booking_requests br on br.family_profile_id = p.id
                    where p.id = (select fam from h_ids) $$,
  $$ values ('Removed account'::text, true, 'deleted'::text, 'Removed'::text, ''::text, ''::text, ''::text) $$, 'names, contact details, address, health notes and request notes are removed');
select is((select count(*)::int from public.bookings where id = (select id from h_bk)), 1, 'the booking record is kept for tax');
select is((select count(*)::int from public.audit_log where action in ('export', 'anonymise')), 4, 'exports and removals are in the audit log');

select * from finish();
rollback;
