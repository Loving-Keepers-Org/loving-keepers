-- Notifications outbox: every PRD event queues the right messages for the right people, once.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);
-- These requests go through the team's shortlist, so direct booking is off here (direct_booking.test.sql covers it).
update public.settings set value = '0' where key = 'direct_match_count';
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000aaf1', 'n.family@example.test',  '{"role":"family","full_name":"Ngozi Eze","country":"NG"}'),
  ('00000000-0000-0000-0000-00000000aaf2', 'n.circle@example.test',  '{"role":"family","full_name":"Emeka Eze","country":"GB"}'),
  ('00000000-0000-0000-0000-00000000aae1', 'n.coord@example.test',   '{"role":"family","full_name":"Coordinator Notify"}'),
  ('00000000-0000-0000-0000-00000000aac1', 'n.cg1@example.test',     '{"role":"caregiver","full_name":"Halima Notify"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000aae1';
update public.profiles set phone = '+2348030000101' where user_id = '00000000-0000-0000-0000-00000000aaf1';
update public.profiles set phone = '+2348030000102' where user_id = '00000000-0000-0000-0000-00000000aac1';

create temporary table n_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000aaf1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000aaf2') as circle,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000aae1') as coord,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000aac1') as cgp,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000aac1') as cg,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on n_ids to authenticated, service_role;

create function pg_temp.sent(p_template text, p_profile uuid) returns text[] language sql as $$
  select coalesce(array_agg(channel::text order by channel::text), '{}') from public.notifications where template = p_template and profile_id = p_profile;
$$;

-- ---------------------------------------------------------------- caregiver application
update public.caregivers set application_submitted_at = now() where id = (select cg from n_ids);
select is(pg_temp.sent('application_received', (select cgp from n_ids)), array['email', 'sms'], 'application received: email and text');
update public.caregivers set status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from n_ids),
  age_groups = '{adult,older_adult}', years_experience = 4, paystack_subaccount_code = 'ACCT_halima', paystack_recipient_code = 'RCP_halima'
where id = (select cg from n_ids);
select is(pg_temp.sent('caregiver_approved', (select cgp from n_ids)), array['email', 'sms'], 'approved: email and text');
update public.caregivers set application_submitted_at = now() + interval '1 second' where id = (select cg from n_ids);
select is((select count(*)::int from public.notifications where template = 'application_received'), 2, 'not sent twice');

insert into public.caregiver_services (caregiver_id, service_code, status) select cg, 'companionship', 'approved' from n_ids;
insert into public.availability (caregiver_id, weekday, start_time, end_time) select cg, d, '07:00', '22:00' from n_ids, generate_series(0, 6) d;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-00000000aaa1', fam, 'Papa Eze', 'older_adult', '3 Bishop Oluwole, VI', lekki, 'Obi', '+2348030000103' from n_ids;
insert into public.authorised_contacts (family_profile_id, care_recipient_id, contact_profile_id, can_view_updates, accepted_at)
select fam, '00000000-0000-0000-0000-00000000aaa1', circle, true, now() from n_ids;

-- ---------------------------------------------------------------- request to booking
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aaf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-00000000aaa1', 'recipient_consent', 'Papa Eze');
create temporary table n_req on commit drop as
select public.create_booking_request('00000000-0000-0000-0000-00000000aaa1', 'companionship', null, day, '09:00', 6, null, '', '') as id from n_ids;
grant select on n_req to authenticated, service_role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aae1","role":"authenticated","aal":"aal2"}', true);
create temporary table n_sl on commit drop as select public.add_to_shortlist((select id from n_req), (select cg from n_ids)) as id;
grant select on n_sl to authenticated, service_role;
select public.confirm_shortlist_availability((select id from n_sl), true);
select public.send_shortlist((select id from n_req), array[(select id from n_sl)]);
reset role;
select is(pg_temp.sent('shortlist_ready', (select fam from n_ids)), array['email', 'sms'], 'profiles ready: the family is told');
select results_eq($$ select (payload ->> 'profiles')::int, payload ->> 'recipient' from public.notifications where template = 'shortlist_ready' limit 1 $$,
  $$ values (1, 'Papa'::text) $$, 'with how many profiles and the recipient''s first name');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aaf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
create temporary table n_bk on commit drop as select public.choose_caregiver((select id from n_sl)) as id;
grant select on n_bk to authenticated, service_role;
reset role;
select is(pg_temp.sent('offer_new', (select cgp from n_ids)), array['email', 'sms'], 'new offer: the caregiver is told');
select is((select count(*)::int from public.notifications where profile_id = (select fam from n_ids) and template = 'offer_new'), 0, 'the family is not');

-- Paid: both sides get the summary; the family's includes the amount and reference.
update public.offers set status = 'accepted', responded_at = now() where booking_id = (select id from n_bk);
insert into public.payments (booking_id, payer_profile_id, paystack_reference, amount_kobo, fee_kobo, status, paid_at)
select id, (select fam from n_ids), 'LK-NOTIFY-1', 1236000, 36000, 'paid', now() from n_bk;
update public.bookings set status = 'confirmed', confirmed_at = now() where id = (select id from n_bk);
select is(pg_temp.sent('booking_confirmed_family', (select fam from n_ids)), array['email', 'sms'], 'booking confirmed: the family');
select is(pg_temp.sent('booking_confirmed_caregiver', (select cgp from n_ids)), array['email', 'sms'], 'and the caregiver');
select results_eq($$ select (payload ->> 'paid_kobo')::bigint, payload ->> 'reference' from public.notifications where template = 'booking_confirmed_family' limit 1 $$,
  $$ values (1236000::bigint, 'LK-NOTIFY-1'::text) $$, 'the family''s message carries the receipt details');

-- ---------------------------------------------------------------- reminders
update public.booking_requests set start_at = now() + interval '20 hours', end_at = now() + interval '26 hours' where id = (select id from n_req);
update public.bookings set start_at = now() + interval '20 hours', end_at = now() + interval '26 hours' where id = (select id from n_bk);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.enqueue_reminders(), 1, 'one visit in the next 24 hours');
select public.enqueue_reminders();
reset role;
select is(pg_temp.sent('reminder_24h', (select cgp from n_ids)), array['email', 'sms'], '24-hour reminder to the caregiver, once');
select is(pg_temp.sent('reminder_24h', (select fam from n_ids)), array['email', 'sms'], 'and the family');
update public.booking_requests set start_at = now() + interval '90 minutes', end_at = now() + interval '7 hours 30 minutes' where id = (select id from n_req);
update public.bookings set start_at = now() + interval '90 minutes', end_at = now() + interval '7 hours 30 minutes' where id = (select id from n_bk);
set local role service_role;
select public.enqueue_reminders();
reset role;
select is(pg_temp.sent('reminder_2h', (select cgp from n_ids)), array['email', 'sms'], '2-hour reminder');

-- ---------------------------------------------------------------- check-in, check-out
create temporary table n_slot on commit drop as select start_at as s, end_at as e from public.bookings where id = (select id from n_bk);
grant select on n_slot to authenticated, service_role;
insert into public.visits (booking_id, slot_start, slot_end, check_in_at)
select (select id from n_bk), s, e, now() from n_slot;
select is(pg_temp.sent('checked_in', (select fam from n_ids)), array['email', 'sms'], 'check-in: the family');
select is(pg_temp.sent('checked_in', (select circle from n_ids)), array['email'], 'and the care circle member (no phone on file)');
update public.visits set check_out_at = now() + interval '6 hours', caregiver_note = 'Lunch and a walk' where booking_id = (select id from n_bk);
select results_eq($$ select (payload ->> 'last')::boolean, payload ->> 'note' from public.notifications where template = 'checked_out' and channel = 'email' and profile_id = (select fam from n_ids) $$,
  $$ values (true, 'Lunch and a walk'::text) $$, 'check-out: the last visit, with the caregiver''s note');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.enqueue_reminders(), 0, 'no reminder for a visit that has started');
reset role;

-- ---------------------------------------------------------------- issue, payout, refund
insert into public.payouts (booking_id, caregiver_id, amount_kobo) select id, (select cg from n_ids), 960000 from n_bk;
insert into public.issues (booking_id, raised_by, type, description, disputed_kobo)
select id, (select fam from n_ids), 'dispute', 'Left early', 200000 from n_bk;
select is(pg_temp.sent('issue_raised_staff', (select coord from n_ids)), array['email'], 'issue raised: coordinators by email');
select is(pg_temp.sent('issue_raised_caregiver', (select cgp from n_ids)), array['email', 'sms'], 'and the caregiver');
update public.issues set status = 'resolved', outcome = 'Left one hour early', closed_at = now() where booking_id = (select id from n_bk);
select is(pg_temp.sent('issue_decided', (select fam from n_ids)), array['email', 'sms'], 'decision: the family');
select is(pg_temp.sent('issue_decided', (select cgp from n_ids)), array['email', 'sms'], 'and the caregiver');

update public.payouts set released_kobo = 760000 where booking_id = (select id from n_bk);
update public.payouts set released_kobo = 860000, status = 'released', released_at = now() where booking_id = (select id from n_bk);
select is((select count(*)::int from public.notifications where template = 'payout_released' and channel = 'email'), 2, 'each payment to the caregiver is announced');

insert into public.refunds (payment_id, amount_kobo, reason, kind) select id, 100000, 'Issue decision', 'other' from public.payments where paystack_reference = 'LK-NOTIFY-1';
update public.refunds set status = 'processed' where reason = 'Issue decision';
select is(pg_temp.sent('refund_sent', (select fam from n_ids)), array['email', 'sms'], 'refund sent: the payer');

-- ---------------------------------------------------------------- cancellation before payment
insert into public.bookings (request_id, caregiver_id, family_profile_id, care_recipient_id, status, start_at, end_at,
  service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo)
select request_id, caregiver_id, family_profile_id, care_recipient_id, 'awaiting_payment', now() + interval '5 days', now() + interval '5 days 6 hours',
  service_kobo, fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo from public.bookings where id = (select id from n_bk);
update public.bookings set status = 'cancelled', cancelled_at = now() where status = 'awaiting_payment' and request_id = (select id from n_req);
select is(pg_temp.sent('booking_cancelled', (select cgp from n_ids)), array['email', 'sms'], 'unpaid booking cancelled: the caregiver''s offer is withdrawn');
select is((select count(*)::int from public.notifications where template like 'booking_cancelled%' and profile_id = (select fam from n_ids)), 0,
  'the family, who did it, is not messaged');

-- ---------------------------------------------------------------- sender
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000aaf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.claim_notifications(5) $$, '42501', null, 'signed-in users cannot take messages from the queue');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
create temporary table n_claim on commit drop as select * from public.claim_notifications(3);
select is((select count(*)::int from n_claim where attempts = 1), 3, 'the sender takes a batch');
select is((select count(*)::int from public.claim_notifications(500) where id in (select id from n_claim)), 0, 'a claimed message is not taken twice');
select public.finish_notification((select id from n_claim order by id limit 1), true, 'em_1', null, false);
select public.finish_notification((select id from n_claim order by id offset 1 limit 1), false, null, 'Resend 500', true);
select public.finish_notification((select id from n_claim order by id offset 2 limit 1), false, null, 'SMS is not set up', false);
reset role;
select results_eq($$ select status::text, send_after > now() from public.notifications where id in (select id from n_claim) order by id $$,
  $$ values ('sent'::text, false), ('queued'::text, true), ('failed'::text, false) $$, 'sent; retried later; failed for good');

select * from finish();
rollback;
