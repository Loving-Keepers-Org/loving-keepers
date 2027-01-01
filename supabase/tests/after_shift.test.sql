-- After the shift: review window, family confirmation and issues, coordinator decisions, payout
-- release queue (partial while disputed), reviews.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
-- These tests cover split-at-payment (payouts_from_balance.test.sql covers paying from the balance).
update public.settings set value = '"split_at_payment"' where key = 'payment_mode';
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000009f1', 'a.family@example.test',   '{"role":"family","full_name":"Funmi Bello","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000009f2', 'a.stranger@example.test', '{"role":"family","full_name":"Other Family","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000009e1', 'a.coord@example.test',    '{"role":"family","full_name":"Coordinator After"}'),
  ('00000000-0000-0000-0000-0000000009c1', 'a.cg1@example.test', '{"role":"caregiver","full_name":"Kemi After"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000009e1';

create temporary table a_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000009f1') as fam,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-0000000009c1') as cg,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on a_ids to authenticated, service_role;

update public.caregivers c set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from a_ids),
  age_groups = '{adult,older_adult}', years_experience = 3, paystack_subaccount_code = 'ACCT_kemi', paystack_recipient_code = 'RCP_kemi'
where c.id = (select cg from a_ids);
insert into public.caregiver_services (caregiver_id, service_code, status) select cg, 'companionship', 'approved' from a_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time) select cg, d, '07:00', '22:00' from a_ids, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000009a1', fam, 'Baba Bello', 'older_adult', '2 Bourdillon, Ikoyi', lekki, 'Tayo', '+2348030000009' from a_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-0000000009a1', 'recipient_consent', 'Baba Bello');
create temporary table a_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-0000000009a1', 'companionship', null, day, '09:00', 6, null, '', '') as id from a_ids;
grant select on a_req to authenticated, service_role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009e1","role":"authenticated","aal":"aal2"}', true);
create temporary table a_sl on commit drop as select public.add_to_shortlist((select id from a_req), (select cg from a_ids)) as id;
grant select on a_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from a_sl), true);
select public.send_shortlist((select id from a_req), array[(select id from a_sl)]);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f1","role":"authenticated","aal":"aal1"}', true);
create temporary table a_bk on commit drop as select public.choose_caregiver((select id from a_sl)) as id;
grant select on a_bk to authenticated, service_role;

-- Paid, accepted, and happening now.
reset role;
update public.offers set status = 'accepted', responded_at = now() where booking_id = (select id from a_bk);
update public.booking_requests set start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes' where id = (select id from a_req);
update public.bookings set status = 'confirmed', confirmed_at = now(), start_at = now() - interval '30 minutes', end_at = now() + interval '5 hours 30 minutes'
where id = (select id from a_bk);
insert into public.payouts (booking_id, caregiver_id, amount_kobo) select id, (select cg from a_ids), 960000 from a_bk;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009c1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temporary table a_v on commit drop as
select public.check_in((select id from a_bk), (select start_at from public.bookings where id = (select id from a_bk)), null, null) as id;
grant select on a_v to authenticated, service_role;
select is(public.check_out_with_log((select id from a_v), null, null, array['company','meals'], 'good', 'good', 'good', 'not_due', false, '', 'All well: lunch, a chat and a short walk outside', '', false)::text, 'review_window', 'checking out opens the review window');
reset role;
select results_eq($$ select status::text, eligible_at > now() from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('pending'::text, true) $$, 'the payout is due 24 hours after check-out');

-- ---------------------------------------------------------------- family issues
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.confirm_completion((select id from a_bk)) $$, 'P0002', null, 'a stranger cannot confirm');
select throws_ok($$ select public.raise_family_issue((select id from a_bk), 'complaint', 'Not my booking but complaining') $$, 'P0002', null, 'or complain');
select is((select count(*)::int from public.booking_issues((select id from a_bk))), 0, 'or read its issues');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.raise_family_issue((select id from a_bk), 'dispute', 'Left two hours early', 0) $$, 'P0001', null, 'a dispute needs an amount');
select throws_ok($$ select public.raise_family_issue((select id from a_bk), 'dispute', 'Left two hours early', 99999999) $$, 'P0001', null, 'no more than the care price');
select throws_ok($$ select public.raise_family_issue((select id from a_bk), 'complaint', 'Bad') $$, 'P0001', null, 'and a real description');
select lives_ok($$ select public.raise_family_issue((select id from a_bk), 'dispute', 'Left two hours early', 200000) $$, 'the family disputes ₦2,000');
reset role;
select is((select status::text from public.bookings where id = (select id from a_bk)), 'issue_raised', 'the booking shows an issue');
select results_eq($$ select status::text, held_kobo from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('on_hold'::text, 200000::bigint) $$, 'only the disputed amount is held');
set local role authenticated;
select throws_ok($$ select public.confirm_completion((select id from a_bk)) $$, 'P0001', null, 'the family cannot confirm while the issue is open');
select is((select count(*)::int from public.booking_issues((select id from a_bk))), 1, 'the family sees their issue');

-- ---------------------------------------------------------------- payout queue
select throws_ok($$ select * from public.release_payouts(array(select id from public.payouts)) $$, '42501', null, 'families cannot release payouts');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009e1","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select payouts_released from public.release_payouts(array(select id from public.payouts where booking_id = (select id from a_bk))) $$,
  $$ values (0) $$, 'nothing is released before it is due');

reset role;
update public.visits set check_in_at = now() - interval '31 hours', check_out_at = now() - interval '25 hours' where id = (select id from a_v);
set local role authenticated;
select lives_ok($$ select public.refresh_payout_queue() $$, 'opening the queue brings due dates up to date');
select results_eq($$ select status::text, eligible_at < now() from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('on_hold'::text, true) $$, 'due, with part held');
create temporary table a_rel1 on commit drop as
select * from public.release_payouts(array(select id from public.payouts where booking_id = (select id from a_bk)));
select results_eq($$ select payouts_released, kobo_released from a_rel1 $$,
  $$ values (1, 760000::bigint) $$, 'the undisputed ₦7,600 is released while the dispute is open');
select results_eq($$ select status::text, released_kobo from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('on_hold'::text, 760000::bigint) $$, 'the payout stays on hold for the rest');

-- ---------------------------------------------------------------- coordinator decision
create temporary table a_res on commit drop as
select * from public.resolve_issue((select id from public.issues where booking_id = (select id from a_bk)), 'Confirmed by check-out times: left 1 hour early', 100000);
select results_eq($$ select family_refund_kobo, booking_status::text from a_res $$,
  $$ values (100000::bigint, 'completed'::text) $$, 'half the disputed amount back to the family; the booking completes');
select results_eq($$ select status::text, amount_kobo, held_kobo from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('eligible'::text, 860000::bigint, 0::bigint) $$, 'the caregiver''s payout drops by the refund and is due');
select throws_ok($$ select * from public.resolve_issue((select id from public.issues where booking_id = (select id from a_bk)), 'Again', 0) $$,
  'P0001', null, 'a decision is recorded once');
create temporary table a_rel2 on commit drop as
select * from public.release_payouts(array(select id from public.payouts where booking_id = (select id from a_bk)));
select results_eq($$ select kobo_released from a_rel2 $$, $$ values (100000::bigint) $$, 'the remaining ₦1,000 is released');
select results_eq($$ select status::text, released_kobo, released_at is not null from public.payouts where booking_id = (select id from a_bk) $$,
  $$ values ('released'::text, 860000::bigint, true) $$, 'the payout is fully paid');
reset role;
select ok(exists (select 1 from public.audit_log where entity = 'payouts' and (after ->> 'status') = 'released'), 'the release is audited');

-- ---------------------------------------------------------------- reviews
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.submit_review((select id from a_bk), 5, 'Lovely') $$, 'P0002', null, 'only the family can rate');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009f1","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.submit_review((select id from a_bk), 6, '') $$, 'P0001', null, '1 to 5 stars');
select lives_ok($$ select public.submit_review((select id from a_bk), 4, 'Kind and patient with Baba') $$, 'the family rates the booking');
select throws_ok($$ select public.submit_review((select id from a_bk), 5, '') $$, 'P0001', null, 'once');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009c1","role":"authenticated","aal":"aal1"}', true);
select results_eq($$ select rating::int, comment from public.my_reviews() $$, $$ values (4, 'Kind and patient with Baba'::text) $$,
  'the caregiver sees the review');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009e1","role":"authenticated","aal":"aal2"}', true);
update public.reviews set visible = false where booking_id = (select id from a_bk);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009c1","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.my_reviews()), 0, 'a hidden review is not shown');

-- ---------------------------------------------------------------- the window ends with no issue
reset role;
insert into public.bookings (request_id, caregiver_id, family_profile_id, care_recipient_id, status, start_at, end_at,
  service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo, review_window_ends_at)
select request_id, caregiver_id, family_profile_id, care_recipient_id, 'review_window', now() - interval '2 days', now() - interval '2 days' + interval '6 hours',
  service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo, now() - interval '1 minute'
from public.bookings where id = (select id from a_bk);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000009e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select public.refresh_payout_queue();
reset role;
select is((select count(*)::int from public.bookings where request_id = (select id from a_req) and status = 'completed'), 2,
  'a review window that ends with no issue completes the booking');

select * from finish();
rollback;
