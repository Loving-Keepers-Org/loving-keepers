-- Custom placement fee: staff ask for it once the family has chosen, the family pays by link, the verified charge places it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000002b1', 'pp.family@example.test', '{"role":"family","full_name":"Ada Paying","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000002b2', 'pp.coord@example.test',  '{"role":"family","full_name":"Payment Coordinator"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-0000000002b2';

insert into public.placement_enquiries (id, full_name, email, assignment_location, caregiver_type, arrangements, caregivers_needed)
values ('00000000-0000-0000-0000-0000000002b0', 'Ada Paying', 'pp.family@example.test', 'Abuja', 'Live-in elderly carer', '{live_in}', 1);

create temporary table pp_day on commit drop as select (now() at time zone 'Africa/Lagos')::date + 10 as start_on;
grant select on pp_day to authenticated, service_role;

-- ---------------------------------------------------------------- who may ask
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002b1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.request_placement_payment('00000000-0000-0000-0000-0000000002b0', 'live_in', false, 1, (select start_on from pp_day)) $$,
  '42501', null, 'families cannot ask for payment');
select throws_ok($$ select * from public.placement_payment_view(repeat('a', 64)) $$, '42501', null, 'the payment page is for the server only');
select throws_ok($$ select * from public.prepare_placement_checkout(repeat('a', 64)) $$, '42501', null, 'and so is starting a checkout');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002b2","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ select public.request_placement_payment('00000000-0000-0000-0000-0000000002b0', 'live_in', false, 1, (select start_on from pp_day)) $$,
  'P0001', 'Ask for payment once the family has chosen a caregiver from the candidates shared', 'not before the family has candidates');
select public.set_placement_status('00000000-0000-0000-0000-0000000002b0', 'candidates_shared', 'Three CVs sent');
select throws_ok($$ select public.request_placement_payment('00000000-0000-0000-0000-0000000002b0', 'weekend', false, 1, (select start_on from pp_day)) $$,
  'P0001', 'Choose the kind of placement', 'only known kinds of placement');
select throws_ok($$ select public.request_placement_payment('00000000-0000-0000-0000-0000000002b0', 'live_in', false, 1, current_date - 3) $$,
  'P0001', 'Choose the caregiver''s start date', 'not a start date in the past');

create temporary table pp_token on commit drop as
select public.request_placement_payment('00000000-0000-0000-0000-0000000002b0', 'live_in', true, 1, (select start_on from pp_day)) as t;
grant select on pp_token to authenticated, service_role;
select is((select char_length(t) from pp_token), 64, 'a long random payment link');
select results_eq($$ select fee_kobo, fee_kind, fee_urgent, start_on from public.placement_enquiries where id = '00000000-0000-0000-0000-0000000002b0' $$,
  $$ select 25000000::bigint, 'live_in'::text, true, start_on from pp_day $$, 'live-in plus urgent: ₦250,000, from the settings');

-- ---------------------------------------------------------------- the family pays (server, service role)
reset role;
select ok(exists (select 1 from public.notifications where template = 'placement_payment_requested' and to_address = 'pp.family@example.test'),
  'the family is emailed the link');
select results_eq($$ select payable, fee_kobo, guarantee_days from public.placement_payment_view((select t from pp_token)) $$,
  $$ values (true, 25000000::bigint, 60) $$, 'the payment page shows the fee and the guarantee');
select is_empty($$ select * from public.placement_payment_view(repeat('b', 64)) $$, 'a wrong link shows nothing');
select throws_ok($$ select * from public.prepare_placement_checkout(repeat('b', 64)) $$, 'P0002', null, 'and cannot start a checkout');

create temporary table pp_ref on commit drop as select * from public.prepare_placement_checkout((select t from pp_token));
select ok((select reference like 'LKP-%' and amount_kobo = 25000000 and payer_email = 'pp.family@example.test' from pp_ref),
  'the checkout uses the fee from the database and the family''s email');

select is(public.record_placement_charge((select reference from pp_ref), 100, 'NGN', 'card', now(), '{}'), 'amount_mismatch', 'a wrong amount is flagged');
select ok((select paid_at is null from public.placement_enquiries where id = '00000000-0000-0000-0000-0000000002b0'), 'and does not place it');
select is(public.record_placement_charge((select reference from pp_ref), 25000000, 'NGN', 'card', now(), '{}'), 'placed', 'the verified charge places it');
select results_eq($$ select status::text, paid_at is not null, guarantee_until - start_on from public.placement_enquiries where id = '00000000-0000-0000-0000-0000000002b0' $$,
  $$ values ('placed'::text, true, 60) $$, 'placed, paid, with 60 days of free replacement from the start date');
select ok(exists (select 1 from public.placement_events where enquiry_id = '00000000-0000-0000-0000-0000000002b0' and to_status = 'placed' and note = 'Placement fee paid online'),
  'the history says it was paid online');
select ok(exists (select 1 from public.notifications where template = 'placement_paid' and to_address = 'pp.family@example.test')
          and exists (select 1 from public.notifications n join public.profiles p on p.id = n.profile_id
                      where n.template = 'placement_paid_staff' and p.user_id = '00000000-0000-0000-0000-0000000002b2'),
  'the family gets a receipt and staff are told');
select is(public.record_placement_charge((select reference from pp_ref), 25000000, 'NGN', 'card', now(), '{}'), 'already_recorded', 'a repeated webhook changes nothing');
select throws_ok($$ select * from public.prepare_placement_checkout((select t from pp_token)) $$, 'P0001', 'The placement fee is already paid. Thank you', 'no paying twice');
select is(public.reconcile_paystack_day(now() - interval '1 minute', now() + interval '1 minute',
  jsonb_build_array(jsonb_build_object('reference', (select reference from pp_ref), 'amount_kobo', 25000000, 'currency', 'NGN'))), 0,
  'the daily reconciliation knows placement payments');

-- ---------------------------------------------------------------- who reads payments
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002b2","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from public.placement_payments where enquiry_id = '00000000-0000-0000-0000-0000000002b0'), 1, 'staff see the payment');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000002b1","role":"authenticated","aal":"aal1"}', true);
select is_empty($$ select id from public.placement_payments $$, 'families do not');

select * from finish();
rollback;
