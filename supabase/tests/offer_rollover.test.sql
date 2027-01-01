-- Fewer refunds: booking windows, the offer deadline, roll-over to the next caregiver, the team's alert, and the availability preview.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);
update public.settings set value = '5' where key = 'direct_match_count';
update public.settings set value = '4' where key = 'offer_response_hours';
update public.settings set value = '12' where key = 'admin_reserve_hours';
update public.settings set value = '72' where key = 'review_lead_time_hours';
update public.settings set value = '90' where key = 'max_advance_days';
update public.settings set value = '24' where key = 'min_lead_time_hours';
update public.settings set value = '"split_at_payment"' where key = 'payment_mode';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000e0f1', 'r.family@example.test', '{"role":"family","full_name":"Ifeoma Ude","country":"NG"}'),
  ('00000000-0000-0000-0000-00000000e0e1', 'r.admin@example.test', '{"role":"family","full_name":"Ada Admin"}'),
  ('00000000-0000-0000-0000-00000000e0c1', 'r.cg1@example.test', '{"role":"caregiver","full_name":"Ama First"}'),
  ('00000000-0000-0000-0000-00000000e0c2', 'r.cg2@example.test', '{"role":"caregiver","full_name":"Bayo Second"}'),
  ('00000000-0000-0000-0000-00000000e0c3', 'r.cg3@example.test', '{"role":"caregiver","full_name":"Chuka Third"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000e0e1';

create temporary table r_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000e0f1') as fam,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 4) as day;
grant select on r_ids to authenticated, anon;

create temporary table r_cg on commit drop as
select split_part(p.full_name, ' ', 1) as who, c.id
from public.caregivers c join public.profiles p on p.id = c.profile_id
where p.user_id::text like '00000000-0000-0000-0000-00000000e0c%';
grant select on r_cg to authenticated;

-- Ama ranks first (most experience), then Bayo, then Chuka. All free 07:00 to 22:00.
update public.caregivers c set
  status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from r_ids),
  age_groups = '{infant,child,teen,adult,older_adult}', years_experience = 1, languages = '{English}',
  paystack_subaccount_code = 'ACCT_test', paystack_recipient_code = 'RCP_test'
where c.id in (select id from r_cg);
update public.caregivers set years_experience = 9 where id = (select id from r_cg where who = 'Ama');
update public.caregivers set years_experience = 5 where id = (select id from r_cg where who = 'Bayo');
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, s, 'approved' from r_cg, unnest(array['companionship', 'postpartum']) s;
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select m.id, d, '07:00', '22:00' from r_cg m, generate_series(0, 6) d;

insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-00000000e0a1', fam, 'Mama Ude', 'older_adult', '3 Admiralty Way, Lekki', lekki, 'Obi', '+2348030000088' from r_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000e0f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-00000000e0a1', 'recipient_consent', 'Mama Ude');
create temporary table r_req (name text, id uuid) on commit drop;
grant select on r_req to authenticated;

-- ---------------------------------------------------------------- booking windows
-- Daily care: the 'shift' package for each service.
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-00000000e0a1', 'postpartum',
    (select code from public.packages where service_code = 'postpartum' and kind = 'shift' and active order by sort_order limit 1),
    (now() at time zone 'Africa/Lagos')::date + 2, '09:00', null, null, '', '', 'phone', null, true) $$,
  'P0001', null, 'care the team reviews needs 72 hours of notice');
select throws_ok($$ select public.create_booking_request('00000000-0000-0000-0000-00000000e0a1', 'companionship',
    (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
    (now() at time zone 'Africa/Lagos')::date + 95, '09:00', null, null, '', '', 'phone', null, true) $$,
  'P0001', null, 'nothing more than 90 days ahead');
insert into r_req select 'sensitive', public.create_booking_request('00000000-0000-0000-0000-00000000e0a1', 'postpartum',
    (select code from public.packages where service_code = 'postpartum' and kind = 'shift' and active order by sort_order limit 1),
    day, '09:00', null, null, '', '', 'phone', null, true) from r_ids;
select ok((select id from r_req where name = 'sensitive') is not null, 'four days ahead is fine for reviewed care');
insert into r_req select 'everyday', public.create_booking_request('00000000-0000-0000-0000-00000000e0a1', 'companionship',
    (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
    day + 1, '09:00', null, null, '', '', 'phone', null, true) from r_ids;
select is((select status::text from public.booking_requests where id = (select id from r_req where name = 'everyday')), 'shortlisted',
  'everyday care is shortlisted straight away');

-- ---------------------------------------------------------------- choosing, and the offer deadline
create temporary table r_bk on commit drop as
select public.choose_caregiver((select shortlist_id from public.request_shortlist((select id from r_req where name = 'everyday')) limit 1)) as id;
grant select on r_bk to authenticated;
reset role;
select is((select caregiver_id from public.bookings where id = (select id from r_bk)), (select id from r_cg where who = 'Ama'),
  'the family chose Ama');
select ok((select expires_at between now() + interval '3 hours 59 minutes' and now() + interval '4 hours 1 minute'
           from public.offers where booking_id = (select id from r_bk) and status = 'sent'),
  'Ama has 4 hours to answer');

-- ---------------------------------------------------------------- roll-over
update public.offers set status = 'declined', decline_reason = 'Family event', responded_at = now()
where booking_id = (select id from r_bk) and status = 'sent';
select is(public.sweep_offers(), 1, 'the sweep picks up the declined booking');
select is((select caregiver_id from public.bookings where id = (select id from r_bk)), (select id from r_cg where who = 'Bayo'),
  'it goes to the next caregiver on the list');
select is((select count(*)::int from public.offers where booking_id = (select id from r_bk) and status = 'sent'
           and caregiver_id = (select id from r_cg where who = 'Bayo')), 1, 'who gets an offer');
select is((select caregiver_id from public.shortlists where request_id = (select id from r_req where name = 'everyday') and chosen),
  (select id from r_cg where who = 'Bayo'), 'the shortlist shows the new choice');
select ok(exists (select 1 from public.notifications where template = 'caregiver_changed' and profile_id = (select fam from r_ids)),
  'the family is told who it went to');
select is(public.sweep_offers(), 0, 'nothing more to do while Bayo has the offer');

-- A lapsed offer rolls over too.
update public.offers set expires_at = now() - interval '1 minute' where booking_id = (select id from r_bk) and status = 'sent';
select is(public.sweep_offers(), 1, 'a lapsed offer is closed and passed on');
select is((select caregiver_id from public.bookings where id = (select id from r_bk)), (select id from r_cg where who = 'Chuka'),
  'to the third caregiver');
select is((select status::text from public.offers where booking_id = (select id from r_bk)
           and caregiver_id = (select id from r_cg where who = 'Bayo')), 'expired', 'Bayo''s offer is marked expired');

-- ---------------------------------------------------------------- the list runs out
update public.offers set status = 'declined', decline_reason = 'Unwell', responded_at = now()
where booking_id = (select id from r_bk) and status = 'sent';
select is(public.sweep_offers(), 1, 'the sweep handles the last decline');
select ok((select caregiver_search_since is not null from public.bookings where id = (select id from r_bk)),
  'the booking is marked as needing a caregiver');
select is((select status::text from public.bookings where id = (select id from r_bk)), 'awaiting_payment',
  'and is not cancelled');
select ok(exists (select 1 from public.notifications where template = 'booking_needs_caregiver'),
  'admins are alerted');
select ok(exists (select 1 from public.notifications where template = 'finding_caregiver' and profile_id = (select fam from r_ids)),
  'the family is told we are finding someone');
select is(public.sweep_offers(), 0, 'and not alerted again every few minutes');

-- Three hours before the start, a second, urgent alert.
update public.bookings set start_at = now() + interval '2 hours', end_at = now() + interval '10 hours' where id = (select id from r_bk);
select is(public.sweep_offers(), 1, 'close to the start, the sweep raises it again');
select ok(exists (select 1 from public.notifications where template = 'booking_needs_caregiver_urgent'), 'as urgent');
select is(public.sweep_offers(), 0, 'once');

-- An admin sending a new offer ends the search.
insert into public.offers (booking_id, caregiver_id, expires_at)
select id, (select id from r_cg where who = 'Ama'), now() + interval '1 hour' from r_bk;
select ok((select caregiver_search_since is null and caregiver_search_urgent_at is null from public.bookings where id = (select id from r_bk)),
  'a new offer clears the alert');

-- ---------------------------------------------------------------- reviewed care does not roll over
create temporary table r_sl on commit drop as select id from public.shortlists where false;
grant all on r_sl to authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000e0e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select public.review_booking_request((select id from r_req where name = 'sensitive'), 'Spoke to Ifeoma; Bayo has newborn experience.');
insert into r_sl select public.add_to_shortlist((select id from r_req where name = 'sensitive'), (select id from r_cg where who = 'Bayo'));
insert into r_sl select public.add_to_shortlist((select id from r_req where name = 'sensitive'), (select id from r_cg where who = 'Chuka'));
select public.confirm_shortlist_availability(id, true) from r_sl;
select public.send_shortlist((select id from r_req where name = 'sensitive'), array(select id from r_sl));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000e0f1","role":"authenticated","aal":"aal1"}', true);
create temporary table r_bk2 on commit drop as
select public.choose_caregiver((select shortlist_id from public.request_shortlist((select id from r_req where name = 'sensitive')) where first_name = 'Bayo')) as id;
grant select on r_bk2 to authenticated;
reset role;
update public.offers set status = 'declined', decline_reason = 'Busy', responded_at = now()
where booking_id = (select id from r_bk2) and status = 'sent';
select is(public.sweep_offers(), 1, 'the sweep picks up the reviewed booking');
select is((select caregiver_id from public.bookings where id = (select id from r_bk2)), (select id from r_cg where who = 'Bayo'),
  'reviewed care is not passed on automatically');
select ok((select caregiver_search_since is not null from public.bookings where id = (select id from r_bk2)), 'the team is alerted instead');

-- ---------------------------------------------------------------- availability preview (no account)
select set_config('request.jwt.claims', '', true);
set local role anon;
select is((public.caregiver_availability('companionship',
    (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
    (select lekki from r_ids), null, null, 'older_adult', (select day from r_ids) + 3, '09:00') ->> 'free')::int, 3,
  'anyone can see how many caregivers are free');
select ok((select (j ->> 'free')::int = 0 and jsonb_array_length(j -> 'alternatives') > 0
           from (select public.caregiver_availability('companionship',
             (select code from public.packages where service_code = 'companionship' and kind = 'shift' and active order by sort_order limit 1),
             (select lekki from r_ids), null, null, 'older_adult', (select day from r_ids) + 3, '21:00') as j) x),
  'when nobody is free (a shift running past 22:00), nearer times are suggested');
reset role;

select * from finish();
rollback;
