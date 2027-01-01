-- Opening new areas: recruiting areas, and the waitlist of families where we don't work yet.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000cf1', 'a.family@example.test', '{"role":"family","full_name":"Ada Family","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000ce1', 'a.coord@example.test',  '{"role":"family","full_name":"Area Coordinator"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-000000000ce1';

insert into public.service_areas (id, name, city, state, active, recruiting, centre_lat, centre_lng, radius_km, lga_code) values
  ('00000000-0000-0000-0000-00000000ca01', 'Test Wuse', 'Abuja', 'FCT Abuja', false, true, 9.07, 7.49, 8, 'TEST.1'),
  ('00000000-0000-0000-0000-00000000ca02', 'Test Closed', 'Abuja', 'FCT Abuja', false, false, 9.10, 7.40, 5, 'TEST.2');

select is((select value from public.settings where key = 'area_ready_caregivers'), '2'::jsonb, 'an LGA needs 2 approved caregivers to open');

-- What the app's server does (service role).
insert into public.care_waitlist (id, full_name, email, state, area, service_code)
values ('00000000-0000-0000-0000-00000000cb01', 'Bisi Waiting', 'bisi@example.test', 'FCT Abuja', 'Maitama', 'companionship');
select throws_ok($$ insert into public.care_waitlist (full_name, email, state, area) values ('Bisi Again', 'BISI@example.test', 'FCT Abuja', 'Garki') $$,
  '23505', null, 'one entry per email and state, whatever the case of the email');
select lives_ok($$ insert into public.care_waitlist (full_name, email, state, area) values ('Bisi Lagos', 'bisi@example.test', 'Lagos', 'Ikeja') $$,
  'the same family can wait in another state');
select throws_ok($$ insert into public.care_waitlist (full_name, email, phone, state, area) values ('Bad Phone', 'x@example.test', '0803000', 'Oyo', 'Bodija') $$,
  '23514', null, 'phones are stored in international format');

-- Anyone, signed in or not.
set local role anon;
select is((select count(*)::int from public.service_areas where id in ('00000000-0000-0000-0000-00000000ca01', '00000000-0000-0000-0000-00000000ca02')), 2,
  'visitors see every LGA, open or not, to choose where they are');
select throws_ok($$ select id from public.care_waitlist $$, '42501', null, 'visitors cannot read the waitlist');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000cf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.care_waitlist $$, 'families cannot read the waitlist');
select throws_ok($$ insert into public.care_waitlist (full_name, email, state, area) values ('Direct', 'd@example.test', 'Oyo', 'Bodija') $$,
  '42501', null, 'or add to it directly');
do $$ begin
  update public.service_areas set active = true where id = '00000000-0000-0000-0000-00000000ca01';
exception when insufficient_privilege then null;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ce1","role":"authenticated","aal":"aal2"}', true);
select is((select full_name from public.care_waitlist where id = '00000000-0000-0000-0000-00000000cb01'), 'Bisi Waiting', 'staff read the waitlist');
select lives_ok($$ update public.care_waitlist set status = 'notified', notified_at = now() where id = '00000000-0000-0000-0000-00000000cb01' $$,
  'and mark families as told');
reset role;
select is((select active from public.service_areas where id = '00000000-0000-0000-0000-00000000ca01'), false, 'a family cannot open an area');

select * from finish();
rollback;
