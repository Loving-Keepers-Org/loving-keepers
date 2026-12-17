-- NIN check through Didit: only the server records results; a final result becomes an "id" check;
-- repeats and late progress events change nothing; caregivers see only their own sessions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000006c1', 'didit.cg@example.test',    '{"role":"caregiver","full_name":"Ada Obi"}'),
  ('00000000-0000-0000-0000-0000000006c2', 'didit.other@example.test', '{"role":"caregiver","full_name":"Bisi Ade"}');

create temporary table d_ids on commit drop as
select
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id
    where p.user_id = '00000000-0000-0000-0000-0000000006c1') as cg;
grant select on d_ids to authenticated, service_role;

insert into public.id_verifications (caregiver_id, session_id, url)
select cg, 'sess-1', 'https://verify.didit.me/session/sess-1' from d_ids;

-- A caregiver cannot write results or call the recorder.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.id_verifications), 1, 'a caregiver sees their own session');
select throws_ok($$ select public.record_didit_status('sess-1', 'Approved') $$, '42501', null, 'a caregiver cannot record a result');
select throws_ok($$ update public.id_verifications set status = 'Approved' $$, '42501', null, 'a caregiver cannot change a session');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000006c2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.id_verifications), 0, 'another caregiver sees none of it');
reset role;

-- The server (service role) records results.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select public.record_didit_status('sess-1', 'In Progress');
select is((select count(*)::int from public.caregiver_checks where caregiver_id = (select cg from d_ids)), 0, 'progress writes no check');

select public.record_didit_status('sess-1', 'Approved');
select results_eq(
  $$ select check_type::text, result::text, provider_ref, checked_at is not null from public.caregiver_checks where caregiver_id = (select cg from d_ids) $$,
  $$ values ('id', 'passed', 'didit:sess-1', true) $$,
  'Approved becomes a passed ID check with the session as reference'
);
select public.record_didit_status('sess-1', 'Approved');
select is((select count(*)::int from public.caregiver_checks where caregiver_id = (select cg from d_ids)), 1, 'a repeated status writes nothing');
select public.record_didit_status('sess-1', 'In Progress');
select is((select status from public.id_verifications where session_id = 'sess-1'), 'Approved', 'a late progress event does not undo a decision');
select public.record_didit_status('sess-unknown', 'Approved');
select is((select count(*)::int from public.caregiver_checks where provider_ref = 'didit:sess-unknown'), 0, 'an unknown session is ignored');

-- A reviewer in the Didit console overturns it: the latest check now fails.
-- (Inside one test transaction both results would share a timestamp; real webhooks arrive apart.)
update public.caregiver_checks set checked_at = checked_at - interval '1 minute' where provider_ref = 'didit:sess-1';
select public.record_didit_status('sess-1', 'Declined');
select is((select count(*)::int from public.caregiver_checks where caregiver_id = (select cg from d_ids)), 2, 'a changed decision adds a check');
reset role;
select is(private.latest_check_passed((select cg from d_ids), 'id'), false, 'the checklist follows the latest result');

select * from finish();
rollback;
