-- Caregiver waitlist: only staff read and update it; sign-ups come through the app's server.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000df1', 'w.family@example.test', '{"role":"family","full_name":"Wale Family","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000de1', 'w.coord@example.test',  '{"role":"family","full_name":"Waitlist Coordinator"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-000000000de1';

-- What the app's server does (service role).
insert into public.caregiver_waitlist (id, full_name, phone, state, area, services, experience, availability)
values ('00000000-0000-0000-0000-00000000d0a1', 'Ngozi Waitlist', '+2348030000991', 'Oyo', 'Bodija', '{companionship}', '3_5', '{weekdays}');

select throws_ok($$ insert into public.caregiver_waitlist (full_name, phone, state, area, services, experience)
                   values ('Second Copy', '+2348030000991', 'Oyo', 'Bodija', '{companionship}', '3_5') $$, '23505', null,
  'one row per phone number');
select throws_ok($$ insert into public.caregiver_waitlist (full_name, phone, state, area, services, experience)
                   values ('Bad Phone', '08030000992', 'Oyo', 'Bodija', '{companionship}', '3_5') $$, '23514', null,
  'phones are stored in international format');
select throws_ok($$ insert into public.caregiver_waitlist (full_name, phone, state, area, services, experience)
                   values ('No Care', '+2348030000993', 'Oyo', 'Bodija', '{}', '3_5') $$, '23514', null,
  'at least one kind of care');
select lives_ok($$ update public.caregiver_waitlist set caregiver_certificate = 'has', bls_certificate = 'willing', police_certificate = 'no'
                   where id = '00000000-0000-0000-0000-00000000d0a1' $$, 'certificate answers are kept');
select throws_ok($$ update public.caregiver_waitlist set bls_certificate = 'maybe' where id = '00000000-0000-0000-0000-00000000d0a1' $$, '23514', null,
  'only has, willing or no');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000df1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.caregiver_waitlist $$, 'families cannot read the waitlist');
select throws_ok($$ insert into public.caregiver_waitlist (full_name, phone, state, area, services, experience)
                   values ('Direct Insert', '+2348030000994', 'Oyo', 'Bodija', '{companionship}', '3_5') $$, '42501', null,
  'or add to it directly');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de1","role":"authenticated","aal":"aal1"}', true);
select is_empty($$ select id from public.caregiver_waitlist $$, 'staff without two-step sign-in see nothing');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000de1","role":"authenticated","aal":"aal2"}', true);
select is((select full_name from public.caregiver_waitlist where id = '00000000-0000-0000-0000-00000000d0a1'), 'Ngozi Waitlist', 'staff read it');
select lives_ok($$ update public.caregiver_waitlist set status = 'contacted', staff_note = 'Called, interested'
                  where id = '00000000-0000-0000-0000-00000000d0a1' $$, 'and update the status');
reset role;
select is((select updated_by from public.caregiver_waitlist where id = '00000000-0000-0000-0000-00000000d0a1'),
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000de1'), 'which records who changed it');

select * from finish();
rollback;
