-- Payments: checkout amounts, the webhook's record function, refunds by the cancellation rules,
-- payouts and holds, reconciliation, and who may do what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);
-- These tests cover split-at-payment (payouts_from_balance.test.sql covers paying from the balance).
update public.settings set value = '"split_at_payment"' where key = 'payment_mode';
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007f1', 'p.family@example.test',   '{"role":"family","full_name":"Ifeoma Nwankwo","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000007f2', 'p.stranger@example.test', '{"role":"family","full_name":"Other Family","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000007e1', 'p.coord@example.test',    '{"role":"family","full_name":"Coordinator Pay"}'),
  ('00000000-0000-0000-0000-0000000007c1', 'p.cg1@example.test', '{"role":"caregiver","full_name":"Ngozi Paid"}'),
  ('00000000-0000-0000-0000-0000000007c2', 'p.cg2@example.test', '{"role":"caregiver","full_name":"Yemi Noaccount"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000007e1';

create temporary table p_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000007f1') as fam,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000007c1') as cg,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000007c2') as cg2,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on p_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from p_ids),
  age_groups = '{adult,older_adult}', years_experience = 3
where c.id in ((select cg from p_ids), (select cg2 from p_ids));
update public.caregivers set paystack_subaccount_code = 'ACCT_ngozi', paystack_recipient_code = 'RCP_ngozi' where id = (select cg from p_ids);
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, 'companionship', 'approved' from public.caregivers where id in ((select cg from p_ids), (select cg2 from p_ids));
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select c, d, '07:00', '22:00' from (select cg as c from p_ids union all select cg2 from p_ids) x, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000007a1', fam, 'Papa Nwankwo', 'older_adult', '9 Ozumba Mbadiwe, VI', lekki, 'Obi', '+2348030000007' from p_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-0000000007a1', 'recipient_consent', 'Papa Nwankwo');
create temporary table p_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-0000000007a1', 'companionship', null, day, '09:00', 6, null, '', '') as id from p_ids;
grant select on p_req to authenticated, service_role;

-- Coordinator matches. In split mode, a caregiver without a payout account is not offered.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007e1","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select full_name from public.match_candidates((select id from p_req)) $$,
  $$ values ('Ngozi Paid') $$, 'split mode: only caregivers with a payout account are matched');
create temporary table p_sl on commit drop as select public.add_to_shortlist((select id from p_req), (select cg from p_ids)) as id;
grant select on p_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from p_sl), true);
select public.send_shortlist((select id from p_req), array[(select id from p_sl)]);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated","aal":"aal1"}', true);
create temporary table p_bk on commit drop as select public.choose_caregiver((select id from p_sl)) as id;
grant select on p_bk to authenticated, service_role;

select results_eq($$ select first_name, full_name, phone from public.booking_caregiver((select id from p_bk)) $$,
  $$ values ('Ngozi'::text, null::text, null::text) $$, 'before payment the family sees the first name only');

-- ---------------------------------------------------------------- checkout
create temporary table p_co (n text, reference text, amount_kobo bigint, fee_kobo bigint, charge bigint, sub text, split boolean) on commit drop;
grant select on p_co to authenticated, service_role;
insert into p_co select 'local', reference, amount_kobo, fee_kobo, transaction_charge_kobo, subaccount_code, split
  from public.prepare_checkout((select id from p_bk), false);
select results_eq($$ select amount_kobo, fee_kobo, charge, sub, split from p_co where n = 'local' $$,
  $$ values (1236000::bigint, 36000::bigint, 276000::bigint, 'ACCT_ngozi'::text, true) $$,
  'local card: ₦12,000 + 3% = ₦12,360; Loving Keepers keeps ₦2,760, the caregiver''s ₦9,600 goes to their subaccount');
insert into p_co select 'intl', reference, amount_kobo, fee_kobo, transaction_charge_kobo, subaccount_code, split
  from public.prepare_checkout((select id from p_bk), true);
select results_eq($$ select amount_kobo, fee_kobo, charge from p_co where n = 'intl' $$,
  $$ values (1260000::bigint, 60000::bigint, 300000::bigint) $$, 'card from abroad: 5% fee, caregiver share unchanged');
select is((select count(*)::int from public.payments), 2, 'the family sees the payments for their booking');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f2","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select * from public.prepare_checkout((select id from p_bk), false) $$, 'P0002', null, 'another family cannot pay for it');
select is((select count(*)::int from public.payments), 0, 'or see its payments');
select throws_ok($$ select public.record_paystack_charge('x', 1, 'NGN', 'NG', 'card', now(), '{}') $$,
  '42501', null, 'signed-in users cannot record a payment');

-- ---------------------------------------------------------------- webhook (service role)
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.record_paystack_charge((select reference from p_co where n = 'intl'), 1000, 'NGN', 'GB', 'card', now(), '{}'),
  'amount_mismatch', 'a different amount is not accepted');
reset role;
select ok(exists (select 1 from public.reconciliation_flags where kind = 'amount_mismatch'), 'and is flagged for an admin');
select is((select status::text from public.bookings where id = (select id from p_bk)), 'awaiting_payment', 'the booking is not confirmed');
set local role service_role;
select is(public.record_paystack_charge((select reference from p_co where n = 'intl'), 1260000, 'NGN', 'GB', 'card', now(), '{"id": 1}'),
  'confirmed', 'the verified amount confirms the booking');
select is(public.record_paystack_charge((select reference from p_co where n = 'intl'), 1260000, 'NGN', 'GB', 'card', now(), '{"id": 1}'),
  'already_recorded', 'a repeated webhook changes nothing');
select is(public.record_paystack_charge((select reference from p_co where n = 'local'), 1236000, 'NGN', 'NG', 'card', now(), '{}'),
  'booking_not_awaiting_payment', 'a second payment for the same booking is recorded but flagged');
select is(public.record_paystack_charge('LK-UNKNOWN', 5000, 'NGN', 'NG', 'card', now(), '{}'), 'unknown_reference', 'an unknown reference is flagged');
reset role;
select results_eq($$ select status::text, confirmed_at is not null from public.bookings where id = (select id from p_bk) $$,
  $$ values ('confirmed'::text, true) $$, 'booking confirmed with the time');
select results_eq($$ select amount_kobo, status::text from public.payouts where booking_id = (select id from p_bk) $$,
  $$ values (960000::bigint, 'pending'::text) $$, 'the payout record opens with the caregiver''s net amount');
select ok(not exists (select 1 from public.reconciliation_flags where kind = 'card_country'), 'a card from abroad paying the 5% fee is fine');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select full_name from public.booking_caregiver((select id from p_bk)) $$,
  $$ values ('Ngozi Paid'::text) $$, 'once paid, the family sees the full name');
select throws_ok($$ select public.release_unpaid_booking((select id from p_bk)) $$, 'P0001', null, 'a paid booking cannot be let go without a coordinator');
reset role;
select is((select count(*)::int from public.reconciliation_flags where kind in ('extra_payment', 'missing_payment')), 2,
  'the double payment and the unknown reference are flagged');

-- ---------------------------------------------------------------- payouts
insert into public.visits (booking_id, check_in_at, check_out_at)
values ((select id from p_bk), now() - interval '32 hours', now() - interval '26 hours');
select results_eq($$ select status::text, eligible_at < now() from public.payouts where booking_id = (select id from p_bk) $$,
  $$ values ('eligible'::text, true) $$, 'eligible 24 hours after the last check-out');
insert into public.issues (booking_id, raised_by, type, description, disputed_kobo)
select id, (select fam from p_ids), 'dispute', 'Left an hour early', 160000 from p_bk;
select results_eq($$ select status::text, held_kobo from public.payouts where booking_id = (select id from p_bk) $$,
  $$ values ('on_hold'::text, 160000::bigint) $$, 'an issue holds only the disputed amount');
update public.issues set status = 'resolved' where booking_id = (select id from p_bk);
select results_eq($$ select status::text, held_kobo from public.payouts where booking_id = (select id from p_bk) $$,
  $$ values ('eligible'::text, 0::bigint) $$, 'resolving the issue lifts the hold');

-- ---------------------------------------------------------------- refunds (coordinator)
update public.bookings set start_at = now() + interval '10 hours', end_at = now() + interval '16 hours' where id = (select id from p_bk);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.refund_quote((select id from p_bk), 'family') $$, '42501', null, 'families cannot create refunds');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007e1","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select caregiver_share_kobo, refund_kobo from public.refund_quote((select id from p_bk), 'family') $$,
  $$ values (300000::bigint, 900000::bigint) $$, 'family cancels 10 hours before: 25% of the service price to the caregiver, the rest refunded');
select results_eq($$ select caregiver_share_kobo, refund_kobo from public.refund_quote((select id from p_bk), 'family', true) $$,
  $$ values (600000::bigint, 600000::bigint) $$, 'no-show: 50%');
select results_eq($$ select refund_kobo from public.refund_quote((select id from p_bk), 'caregiver') $$,
  $$ values (1260000::bigint) $$, 'caregiver cancels: everything back, fee included');
update public.bookings set start_at = now() + interval '30 hours', end_at = now() + interval '36 hours' where id = (select id from p_bk);
select results_eq($$ select caregiver_share_kobo, refund_kobo from public.refund_quote((select id from p_bk), 'family') $$,
  $$ values (0::bigint, 1200000::bigint) $$, '24 hours or more: the full service price back');
update public.bookings set start_at = now() + interval '10 hours', end_at = now() + interval '16 hours' where id = (select id from p_bk);

create temporary table p_rf on commit drop as
select * from public.create_refund((select id from p_bk), 'family', 'Family plans changed', null);
grant select on p_rf to authenticated, service_role;
select is((select amount_kobo from p_rf), 900000::bigint, 'the refund is worked out by the rules');
select results_eq($$ select status::text from public.bookings where id = (select id from p_bk) $$, $$ values ('cancelled'::text) $$,
  'the booking is cancelled');
select is((select amount_kobo from public.payouts where booking_id = (select id from p_bk)), 300000::bigint,
  'the caregiver''s payout becomes the cancellation share');
select throws_ok($$ select * from public.create_refund((select id from p_bk), 'other', 'More back', 400000) $$,
  'P0001', null, 'no more than what was paid can be refunded');

reset role;
set local role service_role;
select is(public.record_paystack_refund('RF_1', (select reference from p_co where n = 'intl'), 'processed', '{}'), 'processed', 'Paystack confirms the refund');
reset role;
select is((select status::text from public.payments where paystack_reference = (select reference from p_co where n = 'intl')),
  'partially_refunded', 'the payment shows a partial refund');

-- ---------------------------------------------------------------- reconciliation
set local role service_role;
select is(public.reconcile_paystack_day(now() - interval '1 day', now() + interval '1 hour',
  jsonb_build_array(jsonb_build_object('reference', (select reference from p_co where n = 'intl'), 'amount_kobo', 1260000))),
  1, 'the local payment we recorded but Paystack does not list is flagged');
reset role;

select * from finish();
rollback;
