-- Caregiver application: submit only when complete; agreement only after approval, current version.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000002c1', 'applicant@example.test', '{"role":"caregiver","full_name":"Halima Musa"}'),
  ('00000000-0000-0000-0000-0000000002f1', 'family@example.test',    '{"role":"family","full_name":"Kemi Ola"}');

create temporary table app_ids on commit drop as
select c.id as cg, c.profile_id as cg_profile
from public.caregivers c join public.profiles p on p.id = c.profile_id
where p.user_id = '00000000-0000-0000-0000-0000000002c1';
grant select on app_ids to authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select is(cardinality(public.caregiver_application_missing()), 13, 'a new application is missing every part except the name given at sign-up');
select throws_ok($$ select public.submit_caregiver_application() $$, 'P0001', null, 'an incomplete application cannot be submitted');
select throws_ok(
  $$ update public.caregivers set application_submitted_at = now() where id = (select cg from app_ids) $$,
  '42501', null, 'a caregiver cannot mark the application submitted directly'
);

-- Fill in every part through ordinary, allowed edits.
update public.caregivers
   set date_of_birth = '1990-04-02', home_area_id = (select id from public.service_areas order by name limit 1),
       languages = '{English,Hausa}', years_experience = 6, age_groups = '{older_adult}', photo_path = 'x/photo.jpg'
 where id = (select cg from app_ids);
insert into public.caregiver_services (caregiver_id, service_code) select cg, 'companionship' from app_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time) select cg, 1, '08:00', '17:00' from app_ids;
insert into public.caregiver_documents (caregiver_id, type, storage_path) select cg, 'id', cg::text || '/id/a.pdf' from app_ids;
insert into public.caregiver_documents (caregiver_id, type, storage_path) select cg, 'caregiver_certificate', cg::text || '/caregiver_certificate/a.pdf' from app_ids;
select ok('bls_certificate' = any (public.caregiver_application_missing()), 'a Basic Life Support certificate is required');
insert into public.caregiver_documents (caregiver_id, type, storage_path) select cg, 'bls_certificate', cg::text || '/bls_certificate/a.pdf' from app_ids;
insert into public.caregiver_references (caregiver_id, name, phone) select cg, 'Ref One', '+2348030000001' from app_ids;
select is(public.caregiver_application_missing(), array['references', 'check_consent'], 'it says exactly what is still missing');

insert into public.caregiver_references (caregiver_id, name, phone) select cg, 'Ref Two', '+2348030000002' from app_ids;
insert into public.consents (profile_id, subject, subject_id, wording_version) select cg_profile, 'background_checks', cg, '2026-12-v1' from app_ids;
select is(cardinality(public.caregiver_application_missing()), 0, 'nothing missing once complete');
select lives_ok($$ select public.submit_caregiver_application() $$, 'a complete application is submitted');
select ok((select application_submitted_at is not null from public.caregivers where id = (select cg from app_ids)), 'submission time recorded');

select throws_ok($$ select public.accept_provider_agreement('2026-12-v1') $$, 'P0001', null, 'no agreement before approval');
select throws_ok(
  $$ update public.caregivers set agreement_accepted_at = now() where id = (select cg from app_ids) $$,
  '42501', null, 'a caregiver cannot set the agreement time directly'
);
reset role;

-- A coordinator's approval (here: the database owner, with no end-user session).
select set_config('request.jwt.claims', '', true);
update public.caregivers set status = 'approved' where id = (select cg from app_ids);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.accept_provider_agreement('2025-01-v0') $$, 'P0001', null, 'an out-of-date agreement version is refused');
select lives_ok($$ select public.accept_provider_agreement('2026-12-v1') $$, 'an approved caregiver accepts the current agreement');
select results_eq(
  $$ select agreement_version, agreement_accepted_at is not null from public.caregivers where id = (select cg from app_ids) $$,
  $$ values ('2026-12-v1'::text, true) $$,
  'agreement version and time stored'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.caregiver_application_missing() $$, '42501', null, 'families have no application');
reset role;

select * from finish();
rollback;
