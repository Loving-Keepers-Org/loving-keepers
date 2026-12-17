-- Care circle invitation email: queued for a new invitation (with or without an account),
-- once only, and not for other changes to the contact.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007f1', 'inv.family@example.test', '{"role":"family","full_name":"Ada Okafor","country":"NG"}'),
  ('00000000-0000-0000-0000-0000000007f2', 'inv.member@example.test', '{"role":"family","full_name":"Ngozi Okafor","country":"US"}');

create temporary table i_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000007f1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000007f2') as member,
  (select id from public.service_areas where active order by name limit 1) as area;
grant select on i_ids to authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
insert into public.care_recipients (id, family_profile_id, name, age_band, address, area_id, emergency_contact_name, emergency_contact_phone)
select '00000000-0000-0000-0000-0000000007a1', fam, 'Mama Okafor', 'older_adult', '12 Admiralty Way, Lekki', area, 'Emeka', '+2348030000001' from i_ids;
select public.record_care_consent('00000000-0000-0000-0000-0000000007a1', 'recipient_consent', 'Mama Okafor');

-- Someone with no account, and someone who already has one.
create temporary table i_contacts (id uuid) on commit drop;
grant insert, select on i_contacts to authenticated;
insert into i_contacts select public.invite_care_contact('00000000-0000-0000-0000-0000000007a1', 'New.Person@example.test', null, true);
insert into i_contacts select public.invite_care_contact('00000000-0000-0000-0000-0000000007a1', 'inv.member@example.test', null, false);
reset role;

select is(
  (select count(*)::int from public.notifications where template = 'care_circle_invite' and to_address = 'new.person@example.test'),
  1, 'a person with no account gets an invitation email'
);
select results_eq(
  $$ select payload ->> 'inviter', payload ->> 'recipient', (payload ->> 'can_manage')::boolean, (payload ->> 'has_account')::boolean, profile_id is null
     from public.notifications where template = 'care_circle_invite' and to_address = 'new.person@example.test' $$,
  $$ values ('Ada Okafor', 'Mama', true, false, true) $$,
  'the email names who invited them, for whom, and what they can do'
);
select results_eq(
  $$ select profile_id = (select member from i_ids), (payload ->> 'has_account')::boolean, payload ->> 'to_first', channel::text
     from public.notifications where template = 'care_circle_invite' and to_address = 'inv.member@example.test' $$,
  $$ values (true, true, 'Ngozi', 'email') $$,
  'someone with an account gets it on their profile, by email only'
);
select is(
  (select count(*)::int from public.notifications where template = 'care_circle_invite' and payload ->> 'recipient' = 'Mama'
     and to_address in ('new.person@example.test', 'inv.member@example.test') and channel = 'sms'),
  0, 'no text message is queued'
);

-- Other changes queue nothing more.
update public.authorised_contacts set can_manage_bookings = false where id in (select id from i_contacts);
select is(
  (select count(*)::int from public.notifications where template = 'care_circle_invite'
     and to_address in ('new.person@example.test', 'inv.member@example.test')),
  2, 'changing permissions sends no new invitation'
);
-- The member accepts on their family page, as a real person would.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007f2","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select public.accept_care_circle((select id from public.authorised_contacts where contact_profile_id = (select member from i_ids)));
reset role;
select is(
  (select count(*)::int from public.notifications where template = 'care_circle_invite' and to_address = 'inv.member@example.test'),
  1, 'accepting sends nothing'
);
update public.authorised_contacts set revoked_at = now() where id in (select id from i_contacts);
select is(
  (select count(*)::int from public.notifications where template = 'care_circle_invite'
     and to_address in ('new.person@example.test', 'inv.member@example.test')),
  2, 'removing someone sends nothing'
);

select * from finish();
rollback;
