-- Caregiver pipeline: only staff move applicants, only allowed moves, only with the checklist done.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000004c1', 'pipeline.cg@example.test',   '{"role":"caregiver","full_name":"Uche Nwosu"}'),
  ('00000000-0000-0000-0000-0000000004e1', 'pipeline.coord@example.test', '{"role":"family","full_name":"Coord One"}'),
  ('00000000-0000-0000-0000-0000000004e2', 'pipeline.other@example.test', '{"role":"family","full_name":"Coord Two"}');
update public.profiles set role = 'coordinator'
 where user_id in ('00000000-0000-0000-0000-0000000004e1', '00000000-0000-0000-0000-0000000004e2');

create temporary table p_ids on commit drop as
select
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id
    where p.user_id = '00000000-0000-0000-0000-0000000004c1') as cg,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000004e1') as coord,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000004e2') as other_coord;
grant select on p_ids to authenticated;

-- A sent application with an ID document and one pending service.
update public.caregivers set application_submitted_at = now() where id = (select cg from p_ids);
insert into public.caregiver_documents (id, caregiver_id, type, storage_path)
select '00000000-0000-0000-0000-00000000d0c1', cg, 'id', cg::text || '/id/a.pdf' from p_ids;
insert into public.caregiver_documents (id, caregiver_id, type, storage_path)
select '00000000-0000-0000-0000-00000000d0c2', cg, 'caregiver_certificate', cg::text || '/caregiver_certificate/a.pdf' from p_ids;
insert into public.caregiver_documents (id, caregiver_id, type, storage_path)
select '00000000-0000-0000-0000-00000000d0c3', cg, 'bls_certificate', cg::text || '/bls_certificate/a.pdf' from p_ids;
insert into public.caregiver_services (id, caregiver_id, service_code)
select '00000000-0000-0000-0000-00000000a0c1', cg, 'companionship' from p_ids;

-- The caregiver cannot move themselves.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000004c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'checks') $$, '42501', null, 'a caregiver cannot move their own application');
select throws_ok($$ select * from public.caregiver_checklist((select cg from p_ids)) $$, '42501', null, 'a caregiver cannot read the checklist');
reset role;

-- A coordinator without two-step sign-in cannot either.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000004e1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'checks') $$, '42501', null, 'staff need two-step sign-in to move applicants');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000004e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;

select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'approved') $$, 'P0001', null, 'Applied cannot jump to Approved');
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'rejected', '  ') $$, 'P0001', null, 'rejecting needs a reason');
select lives_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'checks', 'Starting checks') $$, 'Applied to Checks');
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'interview') $$, 'P0001', null, 'Checks to Interview waits for the checklist');

-- Record the checks. The form tries to name another coordinator; the database stamps the real one.
insert into public.caregiver_checks (caregiver_id, check_type, result, provider_ref, checked_by, checked_at)
select cg, 'id', 'passed', 'PREMBLY-123', other_coord, '2000-01-01' from p_ids;
select results_eq(
  $$ select checked_by = (select coord from p_ids), checked_at > now() - interval '1 minute' from public.caregiver_checks where check_type = 'id' $$,
  $$ values (true, true) $$,
  'who checked and when come from the session and the clock'
);
insert into public.caregiver_checks (caregiver_id, check_type, result) select cg, 'address', 'passed' from p_ids;
insert into public.caregiver_checks (caregiver_id, check_type, result) select cg, 'reference', 'failed' from p_ids;
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'interview') $$, 'P0001', null, 'a failed reference check blocks the move');

insert into public.caregiver_checks (caregiver_id, check_type, result, notes) select cg, 'reference', 'passed', 'Second referee confirmed' from p_ids;
select is(
  (select count(*)::int from public.caregiver_checklist((select cg from p_ids)) where stage = 'checks' and not done),
  3, 'the ID, caregiver certificate and Basic Life Support certificate reviews are left'
);
update public.caregiver_documents set status = 'verified' where id in ('00000000-0000-0000-0000-00000000d0c2', '00000000-0000-0000-0000-00000000d0c3');
select is(
  (select count(*)::int from public.caregiver_checklist((select cg from p_ids)) where stage = 'checks' and not done),
  1, 'only the ID document review is left'
);
update public.caregiver_documents set status = 'verified' where id = '00000000-0000-0000-0000-00000000d0c1';
select is(
  (select reviewed_by from public.caregiver_documents where id = '00000000-0000-0000-0000-00000000d0c1'),
  (select coord from p_ids), 'document reviewer is stamped'
);
select lives_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'interview') $$, 'Checks to Interview once the checklist is done');

select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'approved') $$, 'P0001', null, 'approval waits for interview, practical and a service');
insert into public.caregiver_checks (caregiver_id, check_type, result) select cg, 'interview', 'passed' from p_ids;
insert into public.caregiver_checks (caregiver_id, check_type, result) select cg, 'practical', 'passed' from p_ids;
select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'approved') $$, 'P0001', null, 'approval needs at least one approved service');

update public.caregiver_services set status = 'approved', approved_by = null where caregiver_id = (select cg from p_ids);
select is(
  (select approved_by from public.caregiver_services where caregiver_id = (select cg from p_ids)),
  (select coord from p_ids), 'service approver is stamped'
);
select lives_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'approved', 'Strong practical') $$, 'Interview to Approved');
select is((select status::text from public.caregivers where id = (select cg from p_ids)), 'approved', 'caregiver is approved');

select throws_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'suspended') $$, 'P0001', null, 'suspending needs a reason');
select lives_ok($$ select public.move_caregiver_stage((select cg from p_ids), 'suspended', 'Three strikes') $$, 'Approved to Suspended with a reason');

select results_eq(
  $$ select from_status::text, to_status::text, actor_id = (select coord from p_ids)
     from public.caregiver_status_events e where caregiver_id = (select cg from p_ids) order by e.created_at, e.to_status $$,
  $$ values ('applied'::text, 'checks'::text, true), ('checks', 'interview', true), ('interview', 'approved', true), ('approved', 'suspended', true) $$,
  'every move is in the history with the coordinator'
);
reset role;

select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::int from public.audit_log
    where entity = 'caregivers' and entity_id = (select cg from p_ids)
      and actor_id = (select coord from p_ids) and before ->> 'status' is distinct from after ->> 'status'),
  4, 'every status change is in the audit log with the coordinator as actor'
);

-- References: the caregiver adds and removes, staff mark as called, the caregiver cannot edit after.
insert into public.caregiver_references (id, caregiver_id, name, phone, contacted_at)
select '00000000-0000-0000-0000-00000000f0c1', cg, 'Ref Called', '+2348030000009', now() from p_ids;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000004c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ insert into public.caregiver_references (caregiver_id, name, phone, notes)
  select (select cg from p_ids), 'Ref Sneaky', '+2348030000008', 'Great worker' $$, '42501', null, 'a caregiver cannot write notes on a reference');
select lives_ok($$ insert into public.caregiver_references (caregiver_id, name, phone)
  select (select cg from p_ids), 'Ref New', '+2348030000007' $$, 'a caregiver can add a reference');
update public.caregiver_references set contacted_at = null, notes = 'changed' where id = '00000000-0000-0000-0000-00000000f0c1';
delete from public.caregiver_references where id = '00000000-0000-0000-0000-00000000f0c1';
reset role;
select set_config('request.jwt.claims', '', true);
select is((select notes from public.caregiver_references where id = '00000000-0000-0000-0000-00000000f0c1'), '',
  'a caregiver cannot edit a reference');
select is((select count(*)::int from public.caregiver_references where id = '00000000-0000-0000-0000-00000000f0c1'), 1,
  'a caregiver cannot remove a reference staff have called');

select * from finish();
rollback;
