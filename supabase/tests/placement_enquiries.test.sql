-- Custom placement enquiries: staff-only tracking with a status history.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000ff1', 'p.family@example.test', '{"role":"family","full_name":"Ada Placement","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000fe1', 'p.coord@example.test',  '{"role":"family","full_name":"Placement Coordinator"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-000000000fe1';

-- What the site's server does when the form is sent (service role).
insert into public.placement_enquiries (id, full_name, email, phone, family_location, assignment_location, caregiver_type, care_needs, arrangements, relocation, caregivers_needed)
values ('00000000-0000-0000-0000-00000000f001', 'Ada Placement', 'p.family@example.test', '+2348030000014', 'Abuja', 'Abuja',
        'Live-in elderly carer', 'Daily personal care and company for my mother.', '{live_in}', 'no', 1);
select results_eq($$ select from_status, to_status from public.placement_events where enquiry_id = '00000000-0000-0000-0000-00000000f001' $$,
  $$ values (null::public.placement_status, 'new'::public.placement_status) $$, 'a new enquiry starts its history as new');
select throws_ok($$ insert into public.placement_enquiries (full_name, arrangements) values ('Bad', '{weekend}') $$,
  '23514', null, 'only known arrangements are stored');

-- ---------------------------------------------------------------- families
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ff1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.placement_enquiries $$, 'families cannot read enquiries, even their own');
select is_empty($$ select id from public.placement_events $$, 'or the history');
select throws_ok($$ insert into public.placement_enquiries (full_name) values ('Direct') $$, '42501', null, 'or add one directly');
select throws_ok($$ select public.set_placement_status('00000000-0000-0000-0000-00000000f001', 'placed') $$, '42501', null, 'or change a status');

-- ---------------------------------------------------------------- staff
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000fe1","role":"authenticated","aal":"aal2"}', true);
select is((select full_name from public.placement_enquiries where id = '00000000-0000-0000-0000-00000000f001'), 'Ada Placement', 'staff read enquiries');
select lives_ok($$ select public.set_placement_status('00000000-0000-0000-0000-00000000f001', 'under_review', 'Rang the family; live-in from March.') $$,
  'staff move an enquiry on, with a note');
select throws_ok($$ select public.set_placement_status('00000000-0000-0000-0000-00000000f001', 'under_review') $$,
  'P0001', 'The enquiry already has this status', 'the same status twice is refused');
select lives_ok($$ update public.placement_enquiries set fee_kobo = 15000000, start_on = current_date + 60, staff_note = 'Prefers Hausa speaker'
  where id = '00000000-0000-0000-0000-00000000f001' $$, 'staff record the fee, start date and notes');
select throws_ok($$ select public.set_placement_status('00000000-0000-0000-0000-00000000f001', 'closed') $$,
  'P0001', 'Say why it did not go ahead', 'closing needs a reason');
select lives_ok($$ select public.set_placement_status('00000000-0000-0000-0000-00000000f001', 'closed', '', 'Family hired a relative') $$,
  'closing with a reason works');
select throws_ok($$ delete from public.placement_enquiries where id = '00000000-0000-0000-0000-00000000f001' $$, '42501', null, 'enquiries are never deleted');
select throws_ok($$ insert into public.placement_events (enquiry_id, to_status) values ('00000000-0000-0000-0000-00000000f001', 'placed') $$,
  '42501', null, 'the history cannot be written by hand');
reset role;

select set_eq(
  $$ select to_status::text, note, by_profile_id is not null from public.placement_events
     where enquiry_id = '00000000-0000-0000-0000-00000000f001' and from_status is not null $$,
  $$ values ('under_review'::text, 'Rang the family; live-in from March.'::text, true), ('closed'::text, ''::text, true) $$,
  'each change is in the history, with its note and who made it');
select results_eq($$ select status::text, closed_reason, fee_kobo from public.placement_enquiries where id = '00000000-0000-0000-0000-00000000f001' $$,
  $$ values ('closed'::text, 'Family hired a relative'::text, 15000000::bigint) $$, 'the enquiry keeps its reason and fee');

select * from finish();
rollback;
