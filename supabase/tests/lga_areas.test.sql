-- Areas are Nigeria's LGAs, and an LGA opens to families by itself once enough approved caregivers live there.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

select is((select count(*)::int from public.service_areas), 774, 'every LGA in Nigeria');
select is((select count(distinct state)::int from public.service_areas), 37, 'across the 36 states and the FCT');
select is((select count(*)::int from public.service_areas where state = 'Lagos'), 20, 'Lagos has 20 LGAs');
select set_eq($$ select name from public.service_areas where active $$, array['Eti-Osa', 'Ikeja', 'Lagos Mainland', 'Surulere'],
  'the LGAs the starting Lagos areas covered stay open');
select is((select state from public.service_areas where name = 'Surulere' and active), 'Lagos', 'the Lagos Surulere, not the Oyo one');
select is((select count(*)::int from public.service_areas where name = 'Surulere'), 2, 'LGA names can repeat across states');
select is((select count(*)::int from public.service_areas where recruiting = active), 0, 'closed LGAs recruit caregivers, open ones do not');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000d0a1', 'lga.admin@example.test', '{"role":"family","full_name":"Area Admin"}'),
  ('00000000-0000-0000-0000-00000000d0c1', 'lga.cg1@example.test', '{"role":"caregiver","full_name":"Ngozi One"}'),
  ('00000000-0000-0000-0000-00000000d0c2', 'lga.cg2@example.test', '{"role":"caregiver","full_name":"Tunde Two"}'),
  ('00000000-0000-0000-0000-00000000d0c3', 'lga.cg3@example.test', '{"role":"caregiver","full_name":"Ladi Three"}');
update public.profiles set role = 'admin' where user_id = '00000000-0000-0000-0000-00000000d0a1';

create temporary table l_ids on commit drop as
select
  (select id from public.service_areas where state = 'Oyo' and name = 'Ibadan North') as ibadan,
  (select id from public.service_areas where state = 'Rivers' and name = 'Port-Harcourt') as ph,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000d0c1') as cg1,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000d0c2') as cg2,
  (select c.id from public.caregivers c join public.profiles p on p.id = c.profile_id where p.user_id = '00000000-0000-0000-0000-00000000d0c3') as cg3;

insert into public.care_waitlist (id, full_name, email, state, area, area_id)
select '00000000-0000-0000-0000-00000000d0f1', 'Bisi Ibadan', 'bisi.ibadan@example.test', 'Oyo', 'Ibadan North', ibadan from l_ids;
insert into public.care_waitlist (id, full_name, email, state, area, area_id)
select '00000000-0000-0000-0000-00000000d0f2', 'Chidi Elsewhere', 'chidi.else@example.test', 'Rivers', 'Port-Harcourt', ph from l_ids;

-- One approved caregiver is not enough.
update public.caregivers set home_area_id = (select ibadan from l_ids), status = 'approved' where id = (select cg1 from l_ids);
select is((select active from public.service_areas where id = (select ibadan from l_ids)), false, 'one approved caregiver does not open an LGA');
-- Applying does not count.
update public.caregivers set home_area_id = (select ibadan from l_ids), status = 'applied' where id = (select cg3 from l_ids);
select is((select active from public.service_areas where id = (select ibadan from l_ids)), false, 'caregivers still applying do not count');

-- The second approval opens it.
update public.caregivers set home_area_id = (select ibadan from l_ids), status = 'approved' where id = (select cg2 from l_ids);
select is((select active from public.service_areas where id = (select ibadan from l_ids)), true, 'the second approved caregiver opens the LGA by itself');
select ok((select opened_at is not null and not recruiting from public.service_areas where id = (select ibadan from l_ids)), 'with the time it opened');
select is((select count(*)::int from public.notifications where template = 'area_opened' and to_address = 'bisi.ibadan@example.test'), 1,
  'the family waiting there is emailed');
select is((select status::text from public.care_waitlist where id = '00000000-0000-0000-0000-00000000d0f1'), 'notified', 'and marked as told');
select is((select status::text from public.care_waitlist where id = '00000000-0000-0000-0000-00000000d0f2'), 'waiting', 'families waiting elsewhere are not');
select ok((select count(*) > 0 from public.notifications n join public.profiles p on p.id = n.profile_id
           where n.template = 'area_opened_staff' and p.user_id = '00000000-0000-0000-0000-00000000d0a1'), 'the team is told it opened');

-- Dropping below the number: it stays open and the team hears about it.
update public.caregivers set status = 'suspended' where id = (select cg2 from l_ids);
select is((select active from public.service_areas where id = (select ibadan from l_ids)), true, 'an open LGA stays open when a caregiver leaves');
select ok((select count(*) > 0 from public.notifications n join public.profiles p on p.id = n.profile_id
           where n.template = 'area_thin_staff' and p.user_id = '00000000-0000-0000-0000-00000000d0a1'), 'and the team is told it is short');

-- A paused LGA does not open by itself; switching auto-open back on opens it when it is ready.
update public.service_areas set auto_open = false where id = (select ph from l_ids);
update public.caregivers set home_area_id = (select ph from l_ids), status = 'approved' where id in (select cg1 from l_ids union all select cg3 from l_ids);
select is((select active from public.service_areas where id = (select ph from l_ids)), false, 'a paused LGA stays closed');
update public.service_areas set auto_open = true where id = (select ph from l_ids);
select is((select active from public.service_areas where id = (select ph from l_ids)), true, 'switching auto-open back on opens it when it is ready');

select * from finish();
rollback;
