-- Google accounts finish setting up once; welcome emails; the outbox claims exactly what it is
-- asked for; and the newer notifications (caregiver stages, documents, staff alerts, daily notices).
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- A coordinator to receive staff alerts.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008f0', 'acc.staff@example.test', '{"role":"family","full_name":"Bola Staff","country":"NG"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-0000000008f0';

-- Google sends no role, country or phone; the sign-up form always does.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008f1', 'acc.google@example.test', now(), '{"full_name":"Kemi Adeyemi","name":"Kemi Adeyemi"}'),
  ('00000000-0000-0000-0000-0000000008f3', 'acc.google2@example.test', now(), '{"full_name":"Femi Ojo"}');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008f2', 'acc.form@example.test', '{"role":"family","full_name":"Ada Obi","phone":"+2348030000002","country":"GB"}');

create temporary table a_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f1') as google,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f2') as form,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f3') as google2;
grant select on a_ids to authenticated;

select is((select setup_required from public.profiles where id = (select google from a_ids)), true,
  'an account made with Google must finish setting up');
select is((select setup_required from public.profiles where id = (select form from a_ids)), false,
  'an account made with the sign-up form does not');
select is((select count(*)::int from public.notifications where template = 'welcome' and profile_id in (select google from a_ids union select form from a_ids)), 0,
  'no welcome yet: one is not set up, the other has not confirmed their email');

-- The person cannot skip the step or pick a role by editing their profile.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.profiles set role = 'caregiver' where id = (select google from a_ids) $$, '42501', null,
  'the role cannot be changed directly');
select throws_ok($$ update public.profiles set setup_required = false where id = (select google from a_ids) $$, '42501', null,
  'nor can the setup step be skipped');
select throws_ok($$ select public.complete_account_setup('admin', 'NG', '+2348030000003') $$, 'P0001', null,
  'staff roles cannot be chosen');
select throws_ok($$ select public.complete_account_setup('caregiver', 'Nigeria', '+2348030000003') $$, 'P0001', null,
  'the country must be a two-letter code');
select lives_ok($$ select public.complete_account_setup('caregiver', 'NG', '+2348030000003') $$,
  'the person finishes setting up as a caregiver');
select throws_ok($$ select public.complete_account_setup('family', 'NG', '+2348030000003') $$, 'P0001', null,
  'and cannot do it a second time');
reset role;
select set_config('request.jwt.claims', '', true);

select results_eq(
  $$ select role::text, country, phone, setup_required from public.profiles where id = (select google from a_ids) $$,
  $$ values ('caregiver', 'NG', '+2348030000003', false) $$,
  'role, country and phone are saved and the step is done'
);
select is((select count(*)::int from public.caregivers where profile_id = (select google from a_ids)), 1,
  'a caregiver record is made for the application');
select results_eq(
  $$ select payload ->> 'side', channel::text from public.notifications where template = 'welcome' and profile_id = (select google from a_ids) $$,
  $$ values ('caregiver', 'email') $$,
  'one welcome email, worded for caregivers'
);

-- Confirming an email sends the welcome; confirming again sends nothing more.
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000008f2';
select is((select count(*)::int from public.notifications where template = 'welcome' and profile_id = (select form from a_ids)), 1,
  'confirming the email sends the welcome');
update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000008f2';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000008f2';
select is((select count(*)::int from public.notifications where template = 'welcome' and profile_id = (select form from a_ids)), 1,
  'only once');

-- Promoted staff never pick a side.
update public.profiles set role = 'coordinator' where id = (select google2 from a_ids);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000008f3","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.complete_account_setup('family', 'NG', '+2348030000004') $$, 'P0001', null,
  'a promoted staff member cannot use the setup step');
reset role;
select set_config('request.jwt.claims', '', true);
update public.profiles set role = 'family', status = 'deleted' where id = (select google2 from a_ids);

-- Caregiver stages.
create temporary table a_cg on commit drop as
select id from public.caregivers where profile_id = (select google from a_ids);
update public.caregivers set application_submitted_at = now() where id = (select id from a_cg);
select is((select count(*)::int from public.notifications where template = 'application_submitted_staff'
            and payload ->> 'caregiver_id' = (select id from a_cg)::text
            and profile_id = (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f0')), 1,
  'coordinators hear about a new application');
update public.caregivers set status = 'checks' where id = (select id from a_cg);
update public.caregivers set status = 'interview' where id = (select id from a_cg);
select is((select count(*)::int from public.notifications where template = 'caregiver_interview' and profile_id = (select google from a_ids) and channel = 'email'), 1,
  'the applicant hears they are through to the interview');

-- A rejected document, with the note.
insert into public.caregiver_documents (id, caregiver_id, type, storage_path)
select '00000000-0000-0000-0000-0000000008d1', id, 'certificate', id::text || '/certificate/a.pdf' from a_cg;
update public.caregiver_documents set status = 'rejected', review_note = 'The photo is too dark to read'
 where id = '00000000-0000-0000-0000-0000000008d1';
select results_eq(
  $$ select payload ->> 'doc_type', payload ->> 'note' from public.notifications where template = 'document_rejected' and channel = 'email'
       and profile_id = (select google from a_ids) $$,
  $$ values ('certificate', 'The photo is too dark to read') $$,
  'a rejected document says which one and why'
);

-- Daily notices: a document about to expire.
insert into public.caregiver_documents (caregiver_id, type, storage_path, status, expires_on)
select id, 'police_certificate', id::text || '/police/a.pdf', 'verified', current_date + 10 from a_cg;
select ok(public.enqueue_daily_notices() >= 1, 'the daily job queues notices');
select is((select count(*)::int from public.notifications where template = 'document_expiring' and profile_id = (select google from a_ids) and channel = 'email'), 1,
  'a document expiring within 30 days is flagged');
select public.enqueue_daily_notices();
select is((select count(*)::int from public.notifications where template = 'document_expiring' and profile_id = (select google from a_ids)), 1,
  'and only once');

-- Payment flags reach coordinators.
insert into public.reconciliation_flags (kind, paystack_reference) values ('amount_mismatch', 'LK-ACC-TEST');
-- Counted for this test's coordinator only: every real staff member gets one too.
select is((select count(*)::int from public.notifications where template = 'payment_flag_staff' and payload ->> 'reference' = 'LK-ACC-TEST'
             and profile_id = (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000008f0')), 1,
  'a payment flag emails the coordinator');

-- The outbox claims exactly as many as asked (it used to take more).
update public.notifications set status = 'sent' where status = 'queued';
insert into public.notifications (profile_id, channel, template, payload, to_address)
select (select form from a_ids), 'email', 'welcome', '{}'::jsonb, 'acc.form@example.test' from generate_series(1, 6);
select is((select count(*)::int from public.claim_notifications(3)), 3, 'claiming 3 takes exactly 3');

select * from finish();
rollback;
