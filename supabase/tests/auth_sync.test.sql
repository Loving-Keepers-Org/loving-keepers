-- Phone verification flows from Supabase Auth to the profile, never from the browser.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000001a1', 'new.family@example.test',
        '{"role":"family","full_name":"Ngozi Obi","phone":"+2348031234567"}');

select results_eq(
  $$ select phone, phone_verified from public.profiles where user_id = '00000000-0000-0000-0000-0000000001a1' $$,
  $$ values ('+2348031234567'::text, false) $$,
  'sign-up stores the phone as unverified'
);

-- Supabase Auth stores phones without the plus sign.
update auth.users set phone = '2348031234567' where id = '00000000-0000-0000-0000-0000000001a1';
select is(
  (select phone_verified from public.profiles where user_id = '00000000-0000-0000-0000-0000000001a1'),
  false, 'a phone change alone does not verify'
);

update auth.users set phone_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000001a1';
select results_eq(
  $$ select phone, phone_verified from public.profiles where user_id = '00000000-0000-0000-0000-0000000001a1' $$,
  $$ values ('+2348031234567'::text, true) $$,
  'a confirmed code marks the phone verified, in E.164'
);

update auth.users set phone = '447700900123', phone_confirmed_at = null where id = '00000000-0000-0000-0000-0000000001a1';
select is(
  (select phone_verified from public.profiles where user_id = '00000000-0000-0000-0000-0000000001a1'),
  false, 'changing to a new, unconfirmed phone clears verification'
);

update auth.users set email = 'ngozi@example.test' where id = '00000000-0000-0000-0000-0000000001a1';
select is(
  (select email from public.profiles where user_id = '00000000-0000-0000-0000-0000000001a1'),
  'ngozi@example.test', 'email changes follow Supabase Auth'
);

select * from finish();
rollback;
