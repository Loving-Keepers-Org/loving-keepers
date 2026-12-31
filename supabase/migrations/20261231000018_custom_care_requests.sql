-- Build your care: families describe the care they need in their own way: any mix of services,
-- daytime, overnight, live-in or round-the-clock, any days and hours, and what they want in a
-- caregiver. Care that fits a standard plan is pointed to the booking flow; the rest comes here,
-- and to the Inbox, for a coordinator to price as a custom quote. Accepting that quote turns it
-- into an ordinary care request, as for every quote.

create type public.custom_care_status as enum (
  'new',          -- just arrived
  'under_review', -- a coordinator is looking at it or writing the quote
  'quote_sent',   -- quote emailed, waiting for the family
  'accepted',     -- the family accepted the quote: it is now a care request
  'declined',     -- the family declined the quote
  'closed'        -- did not go ahead
);

create table public.custom_care_requests (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid unique references public.support_conversations (id) on delete set null,
  profile_id uuid references public.profiles (id) on delete set null,
  -- Who is asking.
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  phone text not null default '' check (char_length(phone) <= 40),
  contact_method text not null default 'phone' check (contact_method in ('phone', 'whatsapp', 'email')),
  abroad boolean not null default false,
  -- Who the care is for, and where.
  recipient text not null check (recipient in ('parent', 'child', 'new_mother', 'me', 'other')),
  age_band public.age_band,
  location text not null check (char_length(location) between 2 and 120),
  -- The care.
  services text[] not null check (cardinality(services) between 1 and 10),
  arrangement text not null check (arrangement in ('day', 'overnight', 'live_in', 'round_the_clock', 'hospital')),
  weekdays integer[] not null default '{}' check (weekdays <@ '{0,1,2,3,4,5,6}'::integer[]),
  start_time time,
  hours_per_day numeric(4,2) check (hours_per_day is null or (hours_per_day > 0 and hours_per_day <= 24)),
  duration text not null check (duration in ('one_off', 'few_weeks', 'ongoing', 'not_sure')),
  start_on date,
  caregiver_gender text not null default 'any' check (caregiver_gender in ('any', 'female', 'male')),
  languages text not null default '' check (char_length(languages) <= 200),
  experience text not null default '' check (char_length(experience) <= 500),
  care_needs text not null check (char_length(care_needs) between 10 and 2000),
  budget text not null default '' check (char_length(budget) <= 120),
  other text not null default '' check (char_length(other) <= 1000),
  -- Kept by the team.
  status public.custom_care_status not null default 'new',
  status_changed_at timestamptz not null default now(),
  owner_id uuid references public.profiles (id) on delete set null,
  closed_reason text not null default '' check (char_length(closed_reason) <= 500),
  staff_note text not null default '' check (char_length(staff_note) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'closed' or trim(closed_reason) <> '')
);
create index custom_care_requests_status on public.custom_care_requests (status, created_at desc);

-- The quote written for a request.
alter table public.quotes add column custom_care_request_id uuid references public.custom_care_requests (id) on delete set null;
create index quotes_custom_care_request on public.quotes (custom_care_request_id) where custom_care_request_id is not null;

create trigger custom_care_requests_set_updated_at before update on public.custom_care_requests
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.custom_care_requests
  for each row execute function private.audit_row();

create or replace function private.custom_care_stamp_status()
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
create trigger custom_care_stamp_status before update of status on public.custom_care_requests
  for each row execute function private.custom_care_stamp_status();

-- The request follows its quote: writing one puts a new request under review, sending it, the
-- family's answer and withdrawing it move the request on.
create or replace function private.custom_care_follow_quote()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.custom_care_request_id is null
     or (tg_op = 'UPDATE' and new.status is not distinct from old.status
         and new.custom_care_request_id is not distinct from old.custom_care_request_id) then
    return new;
  end if;
  update public.custom_care_requests r
  set status = case new.status
      when 'draft' then case when r.status = 'new' then 'under_review'::public.custom_care_status else r.status end
      when 'sent' then 'quote_sent'
      when 'accepted' then 'accepted'
      when 'declined' then 'declined'
      when 'withdrawn' then 'under_review'
    end
  where r.id = new.custom_care_request_id and r.status <> 'closed';
  return new;
end;
$$;
create trigger custom_care_follow_quote after insert or update of status, custom_care_request_id on public.quotes
  for each row execute function private.custom_care_follow_quote();

alter table public.custom_care_requests enable row level security;
grant select, update on public.custom_care_requests to authenticated;
revoke insert, delete on public.custom_care_requests from authenticated;
revoke all on public.custom_care_requests from anon;
grant all on public.custom_care_requests to service_role;

-- Staff only. New requests come from the site's server code (service role), which checks them.
create policy "staff read custom care requests" on public.custom_care_requests
  for select to authenticated using ((select private.is_staff()));
create policy "staff update custom care requests" on public.custom_care_requests
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
