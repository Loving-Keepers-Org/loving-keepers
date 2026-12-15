-- Access rules: who can see and change what.
-- Covers PRD acceptance tests: caregiver cannot see an address before payment, an authorised contact
-- sees visit times and nothing else, staff need two-step sign-in, settings changes are audited.
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

-- ---------------------------------------------------------------------------
-- Fixture (as the database owner)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'fam.a@example.test',   '{"role":"family","full_name":"Ada Okafor"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'fam.b@example.test',   '{"role":"family","full_name":"Bola Ade"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'cg.one@example.test',  '{"role":"caregiver","full_name":"Chioma Eze"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'cg.two@example.test',  '{"role":"caregiver","full_name":"Dayo Bello"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'contact@example.test', '{"role":"family","full_name":"Efe Okafor"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'coord@example.test',   '{"role":"admin","full_name":"Funmi Staff"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'admin@example.test',   '{"role":"family","full_name":"Gbenga Founder"}');

select is(
  (select role::text from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e1'),
  'family', 'sign-up cannot ask for a staff role'
);
select is((select count(*)::int from public.caregivers), 2, 'caregiver sign-ups get a caregiver record');

update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set role = 'admin'       where user_id = '00000000-0000-0000-0000-0000000000f1';

create temporary table ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000a1') as fam_a,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000b1') as fam_b,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000d1') as contact,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000000f1') as admin,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id
    where p.user_id = '00000000-0000-0000-0000-0000000000c1') as cg1,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id
    where p.user_id = '00000000-0000-0000-0000-0000000000c2') as cg2;
grant select on ids to authenticated, anon;

insert into public.care_recipients (id, family_profile_id, name, age_band, address, consent_basis, consent_by, consent_wording_version)
select '00000000-0000-0000-0000-00000000aa01', fam_a, 'Mama Okafor', 'older_adult', '12 Admiralty Way, Lekki',
       'recipient_consent', 'Mama Okafor', '2026-12-v1' from ids;
insert into public.care_recipients (id, family_profile_id, name, age_band, address)
select '00000000-0000-0000-0000-00000000bb01', fam_b, 'Tobi Ade', 'child', '4 Herbert Macaulay Way, Yaba' from ids;

insert into public.support_passports (care_recipient_id, communication)
values ('00000000-0000-0000-0000-00000000aa01', 'Speaks Igbo and English; hard of hearing on the left');

insert into public.authorised_contacts (family_profile_id, care_recipient_id, contact_profile_id, can_view_updates)
select fam_a, '00000000-0000-0000-0000-00000000aa01', contact, true from ids;

insert into public.booking_requests (id, family_profile_id, care_recipient_id, service_code, start_at, end_at, hours, quoted_service_kobo)
select '00000000-0000-0000-0000-0000000a0001', fam_a, '00000000-0000-0000-0000-00000000aa01', 'companionship',
       now() + interval '2 days', now() + interval '2 days 5 hours', 5, 1000000 from ids;

insert into public.bookings (id, request_id, caregiver_id, family_profile_id, care_recipient_id, status, start_at, end_at,
                             service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo)
select '00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-0000000a0001', cg1, fam_a,
       '00000000-0000-0000-0000-00000000aa01', 'awaiting_payment',
       now() + interval '2 days', now() + interval '2 days 5 hours', 1000000, 30000, 2000, 200000, 800000 from ids;

insert into public.offers (booking_id, caregiver_id)
select '00000000-0000-0000-0000-0000000b0001', cg1 from ids;

-- ---------------------------------------------------------------------------
-- Families see only their own data
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select results_eq('select name from public.care_recipients', $$ values ('Mama Okafor'::text) $$, 'family A sees only its own recipient');
select is((select count(*)::int from public.support_passports), 1, 'family A sees its own passport');
select is((select count(*)::int from public.bookings), 1, 'family A sees its own booking');
select is((select count(*)::int from public.caregivers), 0, 'family cannot browse caregiver records before a paid booking');
select is((select count(*)::int from public.profiles), 1, 'family sees only its own profile before payment');

select throws_ok(
  $$ update public.profiles set role = 'admin' where user_id = auth.uid() $$,
  '42501', null, 'family cannot make itself an admin'
);
select throws_ok(
  $$ update public.profiles set phone_verified = true where user_id = auth.uid() $$,
  '42501', null, 'family cannot mark its own phone as verified'
);
select throws_ok(
  $$ insert into public.payments (booking_id, payer_profile_id, paystack_reference, amount_kobo, fee_kobo)
     select '00000000-0000-0000-0000-0000000b0001', fam_a, 'forged-ref', 1, 0 from ids $$,
  '42501', null, 'family cannot write a payment'
);
select throws_ok(
  $$ insert into public.booking_requests (family_profile_id, care_recipient_id, service_code, start_at, end_at, hours, quoted_service_kobo)
     select fam_a, '00000000-0000-0000-0000-00000000aa01', 'companionship', now() + interval '3 days', now() + interval '3 days 5 hours', 5, 1 from ids $$,
  '42501', null, 'family cannot insert a request with its own price'
);
select is_empty(
  $$ update public.settings set value = '1' where key = 'commission_bps' returning key $$,
  'family cannot change settings'
);
select is_empty(
  $$ update public.bookings set status = 'confirmed' returning id $$,
  'family cannot confirm its own booking'
);

-- Consent is recorded only through record_care_consent(); a direct write cannot set or backdate it.
insert into public.care_recipients (family_profile_id, name, age_band, consent_basis, consent_by, consent_wording_version, consent_recorded_at)
select fam_a, 'Uncle Obi', 'older_adult', 'recipient_consent', 'Uncle Obi', '2026-12-v1', '2000-01-01' from ids;
select ok(
  (select consent_recorded_at is null and consent_by is null from public.care_recipients where name = 'Uncle Obi'),
  'a direct write cannot set or backdate consent'
);

update public.support_passports set triggers = 'Loud noises' where care_recipient_id = '00000000-0000-0000-0000-00000000aa01';
select is((select version from public.support_passports), 2, 'passport version goes up on every change');

reset role;

-- Family B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq('select name from public.care_recipients', $$ values ('Tobi Ade'::text) $$, 'family B cannot see family A''s recipients');
select is((select count(*)::int from public.bookings), 0, 'family B cannot see family A''s bookings');
select is((select count(*)::int from public.support_passports), 0, 'family B cannot see family A''s passport');
select throws_ok(
  $$ insert into public.authorised_contacts (family_profile_id, care_recipient_id, invite_email)
     select fam_b, '00000000-0000-0000-0000-00000000bb01', 'aunt@example.test' from ids $$,
  '42501', null, 'no Care Circle member without recorded consent'
);
reset role;

-- ---------------------------------------------------------------------------
-- Caregiver: no address before payment, address after
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.care_recipients), 0, 'caregiver cannot see the recipient or address before payment');
select is((select count(*)::int from public.support_passports), 0, 'caregiver cannot see the passport before payment');
select is((select count(*)::int from public.profiles), 1, 'caregiver cannot see the family profile or phone before payment');
select is((select count(*)::int from public.offers), 1, 'caregiver sees the offer');
select is((select duties from public.booking_requests), '', 'caregiver with an offer can read the request duties');

select throws_ok(
  $$ update public.caregivers set status = 'approved' where profile_id = (select id from public.profiles where user_id = auth.uid()) $$,
  '42501', null, 'caregiver cannot approve itself'
);
select throws_ok(
  $$ update public.caregivers set account_last4 = '1234' where profile_id = (select id from public.profiles where user_id = auth.uid()) $$,
  '42501', null, 'caregiver cannot set payout bank details directly'
);
select lives_ok(
  $$ update public.caregivers set bio = 'Ten years caring for older adults' where profile_id = (select id from public.profiles where user_id = auth.uid()) $$,
  'caregiver edits own bio'
);
select throws_ok(
  $$ insert into public.caregiver_services (caregiver_id, service_code, status) select cg1, 'childcare', 'approved' from ids $$,
  '42501', null, 'caregiver cannot self-approve a service'
);
select lives_ok(
  $$ insert into public.caregiver_services (caregiver_id, service_code) select cg1, 'childcare' from ids $$,
  'caregiver applies for a service as pending'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) select 'caregiver-documents', cg1::text || '/id.pdf' from ids $$,
  'caregiver uploads into own folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) select 'caregiver-documents', cg2::text || '/id.pdf' from ids $$,
  '42501', null, 'caregiver cannot upload into another caregiver''s folder'
);
reset role;

-- Payment verified by webhook (server code) confirms the booking; a visit is recorded.
update public.bookings set status = 'confirmed', confirmed_at = now() where id = '00000000-0000-0000-0000-0000000b0001';
insert into public.visits (booking_id, check_in_at, check_out_at)
values ('00000000-0000-0000-0000-0000000b0001', now(), now() + interval '5 hours');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq('select address from public.care_recipients', $$ values ('12 Admiralty Way, Lekki'::text) $$,
  'caregiver sees the address once the booking is paid');
select is((select count(*)::int from public.support_passports), 1, 'assigned caregiver sees the passport once paid');
select is((select count(*)::int from public.profiles), 2, 'caregiver sees the family profile once paid');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.care_recipients), 0, 'another caregiver never sees the recipient');
reset role;

-- ---------------------------------------------------------------------------
-- Authorised contact: visit times for their recipient and nothing else
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.visits), 1, 'contact sees the visit record');
select is(
  (select count(*)::int from public.care_recipients) + (select count(*)::int from public.bookings)
  + (select count(*)::int from public.support_passports) + (select count(*)::int from public.booking_requests)
  + (select count(*)::int from public.payments),
  0, 'contact sees no recipient details, bookings, passport, requests or payments'
);
reset role;

-- ---------------------------------------------------------------------------
-- Staff need two-step sign-in
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.care_recipients), 0, 'coordinator without two-step sign-in sees nothing');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.care_recipients), 3, 'coordinator with two-step sign-in sees all recipients');
select is_empty(
  $$ update public.settings set value = '1' where key = 'commission_bps' returning key $$,
  'coordinator cannot change settings'
);
select is((select count(*)::int from public.audit_log), 0, 'coordinator cannot read the audit log');
reset role;

-- ---------------------------------------------------------------------------
-- Admin changes are audited
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
update public.settings set value = '{"hourly": 2500, "shift": 2000, "weekly": 2000, "monthly": 1500}' where key = 'commission_bps';
select results_eq(
  $$ select a.action, a.after -> 'value' ->> 'hourly' from public.audit_log a
     where a.entity = 'settings' and a.actor_id = (select admin from ids) $$,
  $$ values ('update'::text, '2500'::text) $$,
  'an admin settings change is in the audit log with the admin as actor'
);
select throws_ok(
  $$ delete from public.audit_log $$, '42501', null, 'nobody can delete audit entries'
);
reset role;

-- ---------------------------------------------------------------------------
-- Anonymous visitors read the public rate card only
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select count(*)::int from public.services), 6, 'public site reads the services');
select is((select count(*)::int from public.settings where not is_public), 0, 'public site cannot read internal settings');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anonymous visitors cannot read profiles');
reset role;

select * from finish();
rollback;
