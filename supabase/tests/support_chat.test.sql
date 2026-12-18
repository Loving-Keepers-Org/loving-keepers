-- Support chat: who can read and reply, the conversation counters, and the emails each message queues.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000cf1', 's.family@example.test', '{"role":"family","full_name":"Ada Okafor","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000cf2', 's.other@example.test',  '{"role":"family","full_name":"Bola Other","country":"NG"}'),
  ('00000000-0000-0000-0000-000000000ce1', 's.coord@example.test',  '{"role":"family","full_name":"Chat Coordinator"}');
update public.profiles set role = 'coordinator' where user_id = '00000000-0000-0000-0000-000000000ce1';

create temporary table s_ids on commit drop as
select
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000cf1') as fam,
  (select id from public.profiles where user_id = '00000000-0000-0000-0000-000000000ce1') as coord;
grant select on s_ids to authenticated, service_role;

-- What the app's API does (service role): a signed-in family's thread, and a guest's.
insert into public.support_conversations (id, profile_id, topic, started_on)
select '00000000-0000-0000-0000-00000000c0a1', fam, 'booking', '/services' from s_ids;
insert into public.support_conversations (id, guest_key_hash, guest_name, guest_email, topic)
values ('00000000-0000-0000-0000-00000000c0a2', repeat('ab', 32), 'Kemi Guest', 'kemi@example.test', 'applying');

select throws_ok($$ insert into public.support_conversations (topic) values ('other') $$, '23514', null,
  'a conversation needs a person or a guest token');
select throws_ok($$ insert into public.support_conversations (guest_key_hash) values ('not-a-hash') $$, '23514', null,
  'guest tokens are stored only as hashes');

insert into public.support_messages (conversation_id, sender, sender_profile_id, body)
select '00000000-0000-0000-0000-00000000c0a1', 'visitor', fam, 'Can a caregiver come on Sunday?' from s_ids;
insert into public.support_messages (conversation_id, sender, body)
values ('00000000-0000-0000-0000-00000000c0a1', 'system', 'Thanks for your message.');
insert into public.support_messages (conversation_id, sender, body)
values ('00000000-0000-0000-0000-00000000c0a2', 'visitor', 'How do I apply?'),
       ('00000000-0000-0000-0000-00000000c0a2', 'visitor', 'I have five years of experience.');

select results_eq($$ select unread_staff, unread_visitor, last_sender::text, last_message_preview from public.support_conversations
                    where id = '00000000-0000-0000-0000-00000000c0a1' $$,
  $$ values (1, 0, 'visitor', 'Can a caregiver come on Sunday?') $$, 'a visitor message counts as unread for staff; the system note does not');
select is((select unread_staff from public.support_conversations where id = '00000000-0000-0000-0000-00000000c0a2'), 2,
  'each visitor message adds one');
select is((select count(*)::int from public.notifications n join s_ids on n.profile_id = s_ids.coord
           where n.template = 'support_message_staff' and n.payload ->> 'conversation_id' = '00000000-0000-0000-0000-00000000c0a2'), 1,
  'staff get one email for a burst of messages in the same conversation');
select is((select payload ->> 'name' from public.notifications n join s_ids on n.profile_id = s_ids.coord
           where n.template = 'support_message_staff' and n.payload ->> 'conversation_id' = '00000000-0000-0000-0000-00000000c0a1'), 'Ada Okafor',
  'the staff email names the family');
select is((select channel::text from public.notifications n join s_ids on n.profile_id = s_ids.coord
           where n.template = 'support_message_staff' and n.payload ->> 'conversation_id' = '00000000-0000-0000-0000-00000000c0a1'), 'email',
  'by email only');

-- ---------------------------------------------------------------- families
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000cf1","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq($$ select id from public.support_conversations $$, $$ values ('00000000-0000-0000-0000-00000000c0a1'::uuid) $$,
  'a family sees only their own conversation');
select is((select count(*)::int from public.support_messages), 2, 'and its messages');
select throws_ok($$ insert into public.support_messages (conversation_id, sender, body)
                   values ('00000000-0000-0000-0000-00000000c0a1', 'staff', 'pretend reply') $$, '42501', null,
  'a family cannot write as staff');
select throws_ok($$ insert into public.support_conversations (profile_id, topic) select fam, 'other' from s_ids $$, '42501', null,
  'or start a conversation without the API');
select is_empty($$ update public.support_conversations set status = 'closed' returning id $$, 'or close one');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000cf2","role":"authenticated","aal":"aal1"}', true);
select is_empty($$ select id from public.support_conversations $$, 'another family sees nothing');
select is_empty($$ select id from public.support_messages $$, 'and no messages');

-- ---------------------------------------------------------------- staff
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ce1","role":"authenticated","aal":"aal1"}', true);
select is_empty($$ select id from public.support_conversations $$, 'staff without two-step sign-in see nothing');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000ce1","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.support_conversations where id in ('00000000-0000-0000-0000-00000000c0a1', '00000000-0000-0000-0000-00000000c0a2')), 2, 'staff see every conversation');
select lives_ok($$ insert into public.support_messages (conversation_id, sender, sender_profile_id, body)
                  select '00000000-0000-0000-0000-00000000c0a1', 'staff', coord, 'Yes, Sunday works. Send the request.' from s_ids $$,
  'staff reply');
select throws_ok($$ insert into public.support_messages (conversation_id, sender, sender_profile_id, body)
                   select '00000000-0000-0000-0000-00000000c0a1', 'staff', fam, 'as someone else' from s_ids $$, '42501', null,
  'but only as themselves');
select lives_ok($$ insert into public.support_messages (conversation_id, sender, sender_profile_id, body)
                  select '00000000-0000-0000-0000-00000000c0a2', 'staff', coord, 'Start at lovingkeepers.com/for-caregivers.' from s_ids $$,
  'and reply to a guest');
select lives_ok($$ update public.support_conversations set status = 'closed' where id = '00000000-0000-0000-0000-00000000c0a1' $$,
  'staff close a conversation');
reset role;

select results_eq($$ select unread_staff, unread_visitor, last_sender::text from public.support_conversations
                    where id = '00000000-0000-0000-0000-00000000c0a1' $$,
  $$ values (0, 1, 'staff') $$, 'a staff reply clears unread for staff and counts for the visitor');
select ok((select closed_by = (select coord from s_ids) and closed_at is not null from public.support_conversations
           where id = '00000000-0000-0000-0000-00000000c0a1'), 'closing records who and when');
select is((select to_address from public.notifications n join s_ids on n.profile_id = s_ids.fam where n.template = 'support_reply'),
  's.family@example.test', 'the family is emailed the reply');
select is((select to_address from public.notifications where template = 'support_reply' and profile_id is null
           and payload ->> 'conversation_id' = '00000000-0000-0000-0000-00000000c0a2'),
  'kemi@example.test', 'a guest who gave an email is emailed too');

insert into public.support_messages (conversation_id, sender, sender_profile_id, body)
select '00000000-0000-0000-0000-00000000c0a1', 'visitor', fam, 'One more thing.' from s_ids;
select results_eq($$ select status::text, closed_at is null, closed_by is null from public.support_conversations
                    where id = '00000000-0000-0000-0000-00000000c0a1' $$,
  $$ values ('open', true, true) $$, 'a new visitor message reopens a closed conversation');

select * from finish();
rollback;
