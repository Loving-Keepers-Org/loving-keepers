-- Direct booking: everyday care is shortlisted automatically, sensitive care is not, and the setting caps or turns it off.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);
-- These fixtures use hourly requests, which are switched off on the live site.
update public.settings set value = 'true' where key = 'hourly_bookings';
update public.settings set value = '5' where key = 'direct_match_count';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000d0f1', 'd.family@example.test', '{"role":"family","full_name":"Ngozi Eze","country":"NG"}'),
  ('00000000-0000-0000-0000-00000000d0c1', 'd.cg1@example.test', '{"role":"caregiver","full_name":"Ada Okafor"}'),
  ('00000000-0000-0000-0000-00000000d0c2', 'd.cg2@example.test', '{"role":"caregiver","full_name":"Bisi Lawal"}'),
  ('00000000-0000-0000-0000-00000000d0c3', 'd.cg3@example.test', '{"role":"caregiver","full_name":"Chidi Nwosu"}');

create temporary table d_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-00000000d0f1') as fam,
  (select id from public.service_areas where state = 'Lagos' and name = 'Eti-Osa') as lekki,
  ((now() at time zone 'Africa/Lagos')::date + 3) as day;
grant select on d_ids to authenticated;

create temporary table d_cg on commit drop as
select split_part(p.full_name, ' ', 1) as who, c.id
from public.caregivers c join public.profiles p on p.id = c.profile_id
where p.user_id::text like '00000000-0000-0000-0000-00000000d0c%';
grant select on d_cg to authenticated;

-- All three: approved for companionship and postpartum, home in Lekki, 07:00 to 22:00 every day. Ada has the most experience.
update public.caregivers c set
  status = 'approved', travel_radius_km = 10, home_area_id = (select lekki from d_ids),
  age_groups = '{infant,child,teen,adult,older_adult}', years_experience = 2, languages = '{English}',
  paystack_subaccount_code = 'ACCT_test', paystack_recipient_code = 'RCP_test'
where c.id in (select id from d_cg);
update public.caregivers set years_experience = 9 where id = (select id from d_cg where who = 'Ada');
insert into public.caregiver_services (caregiver_id, service_code, status)
select id, s, 'approved' from d_cg, unnest(array['companionship', 'postpartum']) s;
insert into public.availability (caregiver_id, weekday, start_time, end_time)
select m.id, d, '07:00', '22:00' from d_cg m, generate_series(0, 6) d;

insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-00000000d0a1', fam, 'Papa Eze', 'older_adult', '9 Admiralty Way, Lekki', lekki, 'Obi', '+2348030000077' from d_ids;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d0f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.record_care_consent('00000000-0000-0000-0000-00000000d0a1', 'recipient_consent', 'Papa Eze');
create temporary table d_req (name text, id uuid) on commit drop;
grant select on d_req to authenticated;
insert into d_req select 'everyday', public.create_booking_request('00000000-0000-0000-0000-00000000d0a1', 'companionship', null, day, '09:00', 6, null, '', '') from d_ids;
insert into d_req select 'sensitive', public.create_booking_request('00000000-0000-0000-0000-00000000d0a1', 'postpartum', null, day + 1, '09:00', 6, null, '', '') from d_ids;

-- ---------------------------------------------------------------- everyday care
select is((select status::text from public.booking_requests where id = (select id from d_req where name = 'everyday')), 'shortlisted',
  'everyday care goes straight to the family to choose');
select is((select count(*)::int from public.request_shortlist((select id from d_req where name = 'everyday'))), 3,
  'the family sees every caregiver who passes the filters');
select is((select first_name from public.request_shortlist((select id from d_req where name = 'everyday')) limit 1), 'Ada',
  'best match first');
reset role;
select is((select review_started_at from public.booking_requests where id = (select id from d_req where name = 'everyday')), null,
  'the automatic shortlist does not count as the team starting work');
select ok((select bool_and(sent_to_family_at is not null and not availability_confirmed) from public.shortlists
           where request_id = (select id from d_req where name = 'everyday')),
  'shortlisted as sent, without a phoned availability check');
select is((select count(*)::int from public.notifications where template = 'shortlist_ready' and profile_id = (select fam from d_ids)
           and payload ->> 'request_id' = (select id from d_req where name = 'everyday')::text) > 0, true,
  'the family is told their caregivers are ready');
select is((select count(*)::int from public.notifications where template = 'request_received'
           and payload ->> 'request_id' = (select id from d_req where name = 'everyday')::text), 0,
  'and not told the team will phone around');
select ok((select count(*) from public.notifications where template = 'request_new_staff'
           and payload ->> 'request_id' = (select id from d_req where name = 'everyday')::text) > 0 or not exists (
           select 1 from public.profiles where role = 'admin' and status = 'active'),
  'admins still hear about every request');
insert into storage.objects (bucket_id, name) values ('caregiver-photos', (select id from d_cg where who = 'Ada')::text || '/photo.jpg');
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'caregiver-photos' and name like (select id from d_cg where who = 'Ada')::text || '/%'), 1,
  'the family can open the photos of the caregivers shown');

create temporary table d_booking on commit drop as
select public.choose_caregiver((select shortlist_id from public.request_shortlist((select id from d_req where name = 'everyday')) limit 1)) as id;
grant select on d_booking to authenticated;
select is((select status::text from public.bookings where id = (select id from d_booking)), 'awaiting_payment',
  'choosing makes the booking, waiting for payment');
reset role;
select is((select status::text from public.offers where booking_id = (select id from d_booking)), 'sent',
  'and the caregiver is sent the offer to accept in the app');
select is((select caregiver_id from public.bookings where id = (select id from d_booking)), (select id from d_cg where who = 'Ada'),
  'with the caregiver the family chose');

-- ---------------------------------------------------------------- sensitive care
select is((select status::text from public.booking_requests where id = (select id from d_req where name = 'sensitive')), 'requested',
  'sensitive care waits for the team');
select is((select count(*)::int from public.shortlists where request_id = (select id from d_req where name = 'sensitive')), 0,
  'nobody is shortlisted for it automatically');
select ok((select count(*) from public.notifications where template = 'request_received'
           and payload ->> 'request_id' = (select id from d_req where name = 'sensitive')::text) > 0,
  'the family is told the team has their request');

-- ---------------------------------------------------------------- the setting
update public.settings set value = '1' where key = 'direct_match_count';
set local role authenticated;
insert into d_req select 'capped', public.create_booking_request('00000000-0000-0000-0000-00000000d0a1', 'companionship', null, day + 2, '09:00', 6, null, '', '') from d_ids;
select is((select count(*)::int from public.request_shortlist((select id from d_req where name = 'capped'))), 1,
  'the setting caps how many caregivers are shown');
reset role;
update public.settings set value = '0' where key = 'direct_match_count';
set local role authenticated;
insert into d_req select 'off', public.create_booking_request('00000000-0000-0000-0000-00000000d0a1', 'companionship', null, day + 4, '09:00', 6, null, '', '') from d_ids;
select is((select status::text from public.booking_requests where id = (select id from d_req where name = 'off')), 'requested',
  '0 turns direct booking off');

-- ---------------------------------------------------------------- nobody free
reset role;
update public.settings set value = '5' where key = 'direct_match_count';
select set_config('request.jwt.claims', '', true);
update public.caregivers set status = 'suspended' where id in (select id from d_cg);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d0f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into d_req select 'nobody', public.create_booking_request('00000000-0000-0000-0000-00000000d0a1', 'companionship', null, day + 5, '09:00', 6, null, '', '') from d_ids;
select is((select status::text from public.booking_requests where id = (select id from d_req where name = 'nobody')), 'requested',
  'with nobody free, the request goes to the team');
reset role;
select ok((select count(*) from public.notifications where template = 'request_received'
           and payload ->> 'request_id' = (select id from d_req where name = 'nobody')::text) > 0,
  'and the family is told the team has it');
select is((select count(*)::int from public.shortlists where request_id = (select id from d_req where name = 'nobody')), 0,
  'with no shortlist');

select * from finish();
rollback;
