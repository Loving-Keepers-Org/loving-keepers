-- Paying caregivers from the Loving Keepers balance: what is queued, recording Paystack's answers, failures and retries, and who may do what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);
update public.settings set value = '"hold_and_release"' where key = 'payment_mode';
update public.settings set value = '5' where key = 'direct_match_count';
update public.settings set value = '24' where key = 'min_lead_time_hours';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000f0f1', 'po.family@example.test', '{"role":"family","full_name":"Uche Obi","country":"NG"}'),
  ('00000000-0000-0000-0000-00000000f0e1', 'po.admin@example.test', '{"role":"family","full_name":"Pay Admin"}'),
  ('00000000-0000-0000-0000-00000000f0c1', 'po.cg1@example.test', '{"role":"caregiver","full_name":"Funmi Paid"}'),
  ('00000000-0000-0000-0000-00000000f0c2', 'po.cg2@example.test', '{"role":"caregiver","full_name":"Gozie Nobank"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000f0e1';

create temporary table po_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000f0f1') as fam,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000f0c1') as cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000f0c2') as cg2,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on po_ids to authenticated;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from po_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, paystack_recipient_code = 'RCP_funmi', bank_name = 'Test Bank', account_last4 = '1234'
where c.id = (select cg from po_ids);
update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from po_ids),
  age_groups = '{adult,older_adult}', years_experience = 9
where c.id = (select cg2 from po_ids);
insert into public.caregiver_services (caregiver_id, service_code, status) select c, 'companionship', 'approved' from po_ids, unnest(array[cg, cg2]) c;
insert into public.availability (caregiver_id, weekday, start_time, end_time) select c, d, '07:00', '22:00' from po_ids, unnest(array[cg, cg2]) c, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-00000000f0a1', fam, 'Papa Obi', 'older_adult', '5 Admiralty Way, Lekki', lekki, 'Ada', '+2348030000099' from po_ids;

-- ---------------------------------------------------------------- matching needs somewhere to pay
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000f0f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-00000000f0a1', 'recipient_consent', 'Papa Obi');
create temporary table po_req (n text, id uuid) on commit drop;
grant select on po_req to authenticated;
insert into po_req select 'one', public.create_booking_request('00000000-0000-0000-0000-00000000f0a1', 'companionship',
  (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
  day, '09:00', null, null, '', '', 'phone', null, true) from po_ids;
insert into po_req select 'two', public.create_booking_request('00000000-0000-0000-0000-00000000f0a1', 'companionship',
  (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
  day + 1, '09:00', null, null, '', '', 'phone', null, true) from po_ids;
select results_eq($$ select first_name from public.request_shortlist((select id from po_req where n = 'one')) $$,
  $$ values ('Funmi'::text) $$, 'a caregiver with no bank details is not matched, however experienced');
create temporary table po_bk (n text, id uuid) on commit drop;
grant select on po_bk to authenticated;
insert into po_bk select n, public.choose_caregiver((select shortlist_id from public.request_shortlist(id) limit 1)) from po_req;
reset role;

-- Both bookings completed an hour ago, each with its payout.
select set_config('request.jwt.claims', '', true);
update public.bookings set status = 'completed', completed_at = now() - interval '1 hour' where id in (select id from po_bk);
insert into public.payouts (booking_id, caregiver_id, amount_kobo)
select b.id, b.caregiver_id, b.caregiver_net_kobo from public.bookings b where b.id in (select id from po_bk)
on conflict (booking_id) do nothing;
create temporary table po_po on commit drop as
select k.n, p.id, p.amount_kobo from public.payouts p join po_bk k on k.id = p.booking_id;
grant select on po_po to authenticated;

-- ---------------------------------------------------------------- who may run it
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000f0e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select * from public.claim_payout_transfers(50) $$, '42501', null, 'not even admins can queue transfers from the browser');
select throws_ok($$ select public.record_payout_transfer('x', 'success') $$, '42501', null, 'or record a result');
select throws_ok($$ select * from public.release_payouts(array(select id from po_po)) $$, 'P0001', null,
  'in hold-and-release mode, payouts are not released by hand');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000f0c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ update public.caregivers set paystack_recipient_code = 'RCP_thief' where profile_id = (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000f0c1') $$,
  '42501', null, 'a caregiver cannot change where their pay goes');
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------- queueing
create temporary table po_q on commit drop as select * from public.claim_payout_transfers(50);
select is((select count(*)::int from po_q where reference like 'LKT-%'), 2, 'both due payouts are queued');
select results_eq($$ select amount_kobo, recipient_code from po_q order by amount_kobo limit 1 $$,
  $$ select min(amount_kobo), 'RCP_funmi'::text from po_po $$, 'for the caregiver''s net amount, to their recipient');
select is((select count(*)::int from public.claim_payout_transfers(50)), 2, 'a second run returns the same queued transfers');
select is((select count(*)::int from public.payout_transfers), 2, 'without queueing new ones');

-- ---------------------------------------------------------------- paid
create temporary table po_t on commit drop as
select k.n, t.reference from public.payout_transfers t join po_po k on k.id = t.payout_id;
select public.record_payout_transfer((select reference from po_t where n = 'one'), 'pending', 'TRF_1');
select is((select status from public.payout_transfers where reference = (select reference from po_t where n = 'one')), 'sent',
  'pending at Paystack: sent');
select is((select count(*)::int from public.claim_payout_transfers(50) where reference = (select reference from po_t where n = 'one')), 0,
  'a sent transfer is not sent again');
select public.record_payout_transfer((select reference from po_t where n = 'one'), 'success', 'TRF_1');
select results_eq($$ select status::text, released_kobo = amount_kobo, released_at is not null from public.payouts where id = (select id from po_po where n = 'one') $$,
  $$ values ('released'::text, true, true) $$, 'success: the payout is released in full');
select ok(exists (select 1 from public.notifications where template = 'payout_released'), 'and the caregiver is told');
select public.record_payout_transfer((select reference from po_t where n = 'one'), 'success', 'TRF_1');
select is((select released_kobo from public.payouts where id = (select id from po_po where n = 'one')), (select amount_kobo from po_po where n = 'one'),
  'a repeated webhook does not pay twice');
select is((select count(*)::int from public.claim_payout_transfers(50) where reference = (select reference from po_t where n = 'one')), 0,
  'and a released payout is not queued again');

-- ---------------------------------------------------------------- failed, then retried
select public.record_payout_transfer((select reference from po_t where n = 'two'), 'failed', 'TRF_2', 'Account not found');
select results_eq($$ select status::text, released_kobo from public.payouts where id = (select id from po_po where n = 'two') $$,
  $$ values ('failed'::text, 0::bigint) $$, 'a failed transfer stops the payout, unpaid');
select ok(exists (select 1 from public.notifications where template = 'payout_failed_staff'), 'admins are told');
select is((select count(*)::int from public.claim_payout_transfers(50)), 0, 'a failed payout waits for an admin');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000f0f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.retry_payout((select id from po_po where n = 'two')) $$, '42501', null, 'families cannot retry payouts');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000f0e1","role":"authenticated","aal":"aal2"}', true);
select lives_ok($$ select public.retry_payout((select id from po_po where n = 'two')) $$, 'an admin sends it again');
reset role;
select set_config('request.jwt.claims', '', true);
select is((select count(*)::int from public.claim_payout_transfers(50)), 1, 'with a new transfer');

-- ---------------------------------------------------------------- split mode
update public.settings set value = '"split_at_payment"' where key = 'payment_mode';
select is((select count(*)::int from public.claim_payout_transfers(50)), 0, 'in split mode nothing is sent from the balance');

select * from finish();
rollback;
