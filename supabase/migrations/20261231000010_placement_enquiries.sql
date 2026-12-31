-- Custom placement enquiries, tracked from the first message to the end of post-placement
-- follow-up. The enquiry still arrives in the Inbox (that is where the team replies); this keeps
-- its details and its progress in one place, with a history of every status change.

create type public.placement_status as enum (
  'new',               -- just arrived
  'under_review',      -- discussing and assessing the family's requirements
  'info_needed',       -- waiting for the family to tell us more
  'quote_sent',        -- placement fee quoted, waiting for the family to agree
  'sourcing',          -- finding and checking candidates
  'candidates_shared', -- shortlist sent; the family is interviewing and choosing
  'placed',            -- caregiver chosen, start date and terms agreed
  'follow_up',         -- caregiver started; post-placement follow-up under way
  'completed',         -- follow-up finished
  'closed'             -- did not go ahead
);

create table public.placement_enquiries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid unique references public.support_conversations (id) on delete set null,
  profile_id uuid references public.profiles (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null default '' check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  family_location text not null default '' check (char_length(family_location) <= 120),
  assignment_location text not null default '' check (char_length(assignment_location) <= 120),
  caregiver_type text not null default '' check (char_length(caregiver_type) <= 200),
  care_needs text not null default '' check (char_length(care_needs) <= 4000),
  arrangements text[] not null default '{}' check (arrangements <@ array['long_term', 'live_in', 'direct_employment']::text[]),
  relocation text check (relocation in ('yes', 'no', 'not_sure')),
  schedule text not null default '' check (char_length(schedule) <= 500),
  start_wanted text not null default '' check (char_length(start_wanted) <= 60),
  training text not null default '' check (char_length(training) <= 500),
  accommodation text not null default '' check (char_length(accommodation) <= 500),
  salary text not null default '' check (char_length(salary) <= 120),
  caregivers_needed integer not null default 1 check (caregivers_needed between 1 and 50),
  other text not null default '' check (char_length(other) <= 1000),
  -- Kept by the team.
  status public.placement_status not null default 'new',
  status_changed_at timestamptz not null default now(),
  owner_id uuid references public.profiles (id) on delete set null,
  fee_kobo bigint check (fee_kobo is null or fee_kobo > 0),
  start_on date,
  follow_up_until date,
  closed_reason text not null default '' check (char_length(closed_reason) <= 500),
  staff_note text not null default '' check (char_length(staff_note) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'closed' or trim(closed_reason) <> ''),
  check (follow_up_until is null or start_on is null or follow_up_until >= start_on)
);
create index placement_enquiries_status on public.placement_enquiries (status, created_at desc);

-- Each status change, with an optional note, for the timeline on the enquiry page.
create table public.placement_events (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.placement_enquiries (id) on delete cascade,
  from_status public.placement_status,
  to_status public.placement_status not null,
  note text not null default '' check (char_length(note) <= 1000),
  by_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index placement_events_enquiry on public.placement_events (enquiry_id, created_at);

create trigger placement_enquiries_set_updated_at before update on public.placement_enquiries
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.placement_enquiries
  for each row execute function private.audit_row();

-- The status history writes itself, so it cannot be skipped or edited.
create or replace function private.placement_log_status()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.placement_events (enquiry_id, from_status, to_status, by_profile_id)
    values (new.id, null, new.status, private.current_profile_id());
  elsif new.status is distinct from old.status then
    insert into public.placement_events (enquiry_id, from_status, to_status, note, by_profile_id)
    values (new.id, old.status, new.status,
            left(coalesce(nullif(current_setting('app.placement_note', true), ''), ''), 1000),
            private.current_profile_id());
  end if;
  return new;
end;
$$;
create trigger placement_log_status after insert or update of status on public.placement_enquiries
  for each row execute function private.placement_log_status();

create or replace function private.placement_stamp_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;
create trigger placement_stamp_status before update of status on public.placement_enquiries
  for each row execute function private.placement_stamp_status();

alter table public.placement_enquiries enable row level security;
alter table public.placement_events enable row level security;
grant select, update on public.placement_enquiries to authenticated;
revoke insert, delete on public.placement_enquiries from authenticated;
grant select on public.placement_events to authenticated;
revoke insert, update, delete on public.placement_events from authenticated;
revoke all on public.placement_enquiries, public.placement_events from anon;
grant all on public.placement_enquiries, public.placement_events to service_role;

-- Staff only. New enquiries come from the site's server code (service role).
create policy "staff read placement enquiries" on public.placement_enquiries
  for select to authenticated using ((select private.is_staff()));
create policy "staff update placement enquiries" on public.placement_enquiries
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "staff read placement events" on public.placement_events
  for select to authenticated using ((select private.is_staff()));

-- Changes the status with a note for the timeline. Staff only.
create or replace function public.set_placement_status(p_enquiry_id uuid, p_status public.placement_status, p_note text default '', p_closed_reason text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  e public.placement_enquiries;
begin
  perform private.require_staff();
  select * into e from public.placement_enquiries where id = p_enquiry_id for update;
  if e.id is null then
    raise exception 'Enquiry not found' using errcode = 'P0002';
  end if;
  if e.status = p_status then
    raise exception 'The enquiry already has this status' using errcode = 'P0001', hint = 'status';
  end if;
  if p_status = 'closed' and length(trim(coalesce(p_closed_reason, ''))) < 3 then
    raise exception 'Say why it did not go ahead' using errcode = 'P0001', hint = 'closed_reason';
  end if;
  perform set_config('app.placement_note', left(trim(coalesce(p_note, '')), 1000), true);
  update public.placement_enquiries
  set status = p_status,
      closed_reason = case when p_status = 'closed' then left(trim(p_closed_reason), 500) else closed_reason end
  where id = e.id;
  perform set_config('app.placement_note', '', true);
end;
$$;
revoke execute on function public.set_placement_status(uuid, public.placement_status, text, text) from public, anon;
grant execute on function public.set_placement_status(uuid, public.placement_status, text, text) to authenticated;

-- Enquiries sent before this table existed: one row each, from the Inbox conversation. Their
-- details stay in the conversation's first message.
insert into public.placement_enquiries (conversation_id, profile_id, full_name, email, care_needs, status, created_at, status_changed_at, closed_reason)
select c.id, c.profile_id,
       left(coalesce(nullif(trim(p.full_name), ''), nullif(trim(c.guest_name), ''), 'Unknown'), 120),
       left(coalesce(p.email, c.guest_email, ''), 200),
       left(coalesce((select m.body from public.support_messages m where m.conversation_id = c.id and m.sender = 'visitor' order by m.created_at limit 1), ''), 4000),
       case when c.status = 'closed' then 'closed'::public.placement_status else 'new'::public.placement_status end,
       c.created_at, c.created_at,
       case when c.status = 'closed' then 'Closed in the Inbox before tracking began' else '' end
from public.support_conversations c
left join public.profiles p on p.id = c.profile_id
where c.started_on = '/custom-placement'
on conflict (conversation_id) do nothing;
