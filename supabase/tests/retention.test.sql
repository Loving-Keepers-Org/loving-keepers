-- Retention: documents and photos of applicants rejected more than 6 months ago are listed and deleted;
-- nobody else's are, and only the server can do it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000dc1', 'r.old@example.test',    '{"role":"caregiver","full_name":"Old Reject"}'),
  ('00000000-0000-0000-0000-000000000dc2', 'r.recent@example.test', '{"role":"caregiver","full_name":"Recent Reject"}'),
  ('00000000-0000-0000-0000-000000000dc3', 'r.ok@example.test',     '{"role":"caregiver","full_name":"Approved One"}');

create temporary table r_ids on commit drop as
select
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000dc1') as old_cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000dc2') as recent_cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-000000000dc3') as ok_cg;
grant select on r_ids to authenticated, service_role;

update public.caregivers set status = 'rejected', photo_path = id::text || '/photo.jpg' where id in (select old_cg from r_ids union all select recent_cg from r_ids);
update public.caregivers set status = 'approved', photo_path = id::text || '/photo.jpg' where id = (select ok_cg from r_ids);
insert into public.caregiver_status_events (caregiver_id, from_status, to_status, note, created_at)
select old_cg, 'applied'::public.caregiver_status, 'rejected'::public.caregiver_status, 'Did not pass checks', now() - interval '7 months' from r_ids
union all select recent_cg, 'applied', 'rejected', 'Did not pass checks', now() - interval '2 months' from r_ids
union all select ok_cg, 'applied', 'rejected', 'Mistake, later approved', now() - interval '8 months' from r_ids;
insert into public.caregiver_documents (caregiver_id, type, storage_path)
select c, 'id', c::text || '/id/a.pdf' from r_ids, unnest(array[old_cg, recent_cg, ok_cg]) c;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000dc1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.retention_due_files() $$, '42501', null, 'signed-in people cannot list files due for deletion');
select throws_ok($$ select public.forget_documents('{}', '{}') $$, '42501', null, 'or delete records');
reset role;

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
create temporary table r_due on commit drop as select * from public.retention_due_files();
select is((select count(*)::int from r_due), 2, 'the document and photo of the applicant rejected 7 months ago are due');
select ok((select bool_and(caregiver_id = (select old_cg from r_ids)) from r_due), 'and nobody else''s');
select is(
  public.forget_documents(
    (select array_agg(document_id) from r_due where document_id is not null) || array[(select d.id from public.caregiver_documents d where d.caregiver_id = (select ok_cg from r_ids))],
    array[(select old_cg from r_ids), (select ok_cg from r_ids)]),
  2, 'forgetting deletes only what is due, even if asked for more');
reset role;
select is((select count(*)::int from public.caregiver_documents where caregiver_id in (select old_cg from r_ids)), 0, 'the old documents are gone');
select results_eq($$ select count(*)::int from public.caregiver_documents d join r_ids on d.caregiver_id in (r_ids.recent_cg, r_ids.ok_cg) $$,
  $$ values (2) $$, 'others are kept');
select ok(exists (select 1 from public.audit_log where entity = 'caregiver_documents' and action = 'delete'), 'the deletion is audited');

select * from finish();
rollback;
