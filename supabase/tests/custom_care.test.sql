-- Build your care requests: staff-only tracking, and a status that follows the quote written for it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000018f1', 'cc.family@example.test', '{"role":"family","full_name":"Bisi Custom","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000018e1', 'cc.coord@example.test',  '{"role":"family","full_name":"Custom Coordinator"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-0000000018e1';

-- What the site's server does when the form is sent (service role).
insert into public.custom_care_requests (id, full_name, email, phone, recipient, age_band, location, services, arrangement, weekdays, start_time, hours_per_day, duration, care_needs)
values ('00000000-0000-0000-0000-00000000c001', 'Bisi Custom', 'cc.family@example.test', '+2348030000018', 'parent', 'older_adult', 'Wuse, Abuja',
        '{companionship,domestic_help}', 'overnight', '{1,3,5}', '20:00', 12, 'ongoing', 'Company through the night and help to the toilet.');
select is((select status::text from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'new', 'a request starts as new');
select throws_ok($$ insert into public.custom_care_requests (full_name, email, recipient, location, services, arrangement, duration, care_needs)
                    values ('Bad', 'b@example.test', 'parent', 'Lagos', '{companionship}', 'weekend', 'ongoing', 'Ten characters at least') $$,
  '23514', null, 'only known arrangements are stored');
select throws_ok($$ insert into public.custom_care_requests (full_name, email, recipient, location, services, arrangement, duration, care_needs)
                    values ('Bad', 'b@example.test', 'parent', 'Lagos', '{}', 'day', 'ongoing', 'Ten characters at least') $$,
  '23514', null, 'at least one service is asked for');

-- ---------------------------------------------------------------- families and visitors
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000018f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select id from public.custom_care_requests $$, 'families cannot read requests, even their own');
select throws_ok($$ insert into public.custom_care_requests (full_name, email, recipient, location, services, arrangement, duration, care_needs)
                    values ('Direct', 'd@example.test', 'me', 'Lagos', '{companionship}', 'day', 'ongoing', 'Ten characters at least') $$,
  '42501', null, 'or add one directly');
reset role;
set local role anon;
select throws_ok($$ select id from public.custom_care_requests $$, '42501', null, 'visitors cannot read requests');
reset role;

-- ---------------------------------------------------------------- staff
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000018e1","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select full_name from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'Bisi Custom', 'staff read requests');
select lives_ok($$ update public.custom_care_requests set staff_note = 'Rang Bisi: Monday, Wednesday, Friday nights.' where id = '00000000-0000-0000-0000-00000000c001' $$,
  'staff keep notes');
select throws_ok($$ update public.custom_care_requests set status = 'closed' where id = '00000000-0000-0000-0000-00000000c001' $$,
  '23514', null, 'closing needs a reason');
select throws_ok($$ delete from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001' $$, '42501', null, 'requests are never deleted');
reset role;

-- ---------------------------------------------------------------- the quote
insert into public.quotes (id, email, full_name, service_code, title, start_date, end_date, start_time, hours_per_day, weekdays, price_kobo, expires_on, custom_care_request_id)
values ('00000000-0000-0000-0000-00000000c0a1', 'cc.family@example.test', 'Bisi Custom', 'companionship', 'Overnight care for a parent',
        current_date + 10, current_date + 40, '20:00', 12, '{1,3,5}', 30000000, current_date + 7, '00000000-0000-0000-0000-00000000c001');
select is((select status::text from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'under_review', 'writing a quote puts the request under review');
update public.quotes set status = 'sent', sent_at = now() where id = '00000000-0000-0000-0000-00000000c0a1';
select is((select status::text from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'quote_sent', 'sending it marks the quote sent');
select ok((select status_changed_at > now() - interval '1 minute' from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'),
  'the change is stamped');
update public.quotes set status = 'accepted', responded_at = now() where id = '00000000-0000-0000-0000-00000000c0a1';
select is((select status::text from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'accepted', 'the family accepting it marks it accepted');

update public.custom_care_requests set status = 'closed', closed_reason = 'Test' where id = '00000000-0000-0000-0000-00000000c001';
update public.quotes set status = 'withdrawn' where id = '00000000-0000-0000-0000-00000000c0a1';
select is((select status::text from public.custom_care_requests where id = '00000000-0000-0000-0000-00000000c001'), 'closed', 'a closed request stays closed');
select ok(exists (select 1 from public.audit_log where entity = 'custom_care_requests'), 'changes are in the audit log');

select * from finish();
rollback;
