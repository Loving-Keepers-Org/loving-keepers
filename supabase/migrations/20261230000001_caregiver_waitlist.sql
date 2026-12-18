-- Caregiver waitlist: people who want to work with Loving Keepers before applications open in their
-- area. The public page (/join) writes through the app's server (service role) with rate limits; staff
-- read and work through it in the admin console (/admin/waitlist).
--
-- One row per phone number: joining again updates the details instead of adding a duplicate.

create type public.waitlist_status as enum ('new', 'contacted', 'invited', 'not_suitable');

create table public.caregiver_waitlist (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp boolean not null default true,
  email text check (char_length(email) <= 200),
  state text not null check (char_length(state) <= 60),
  area text not null check (char_length(btrim(area)) between 2 and 120),
  services text[] not null default '{}' check (cardinality(services) between 1 and 12),
  experience text not null check (experience in ('none', 'under_1', '1_2', '3_5', '6_plus')),
  availability text[] not null default '{}' check (availability <@ array['weekdays', 'weekends', 'nights', 'live_in']),
  note text check (char_length(note) <= 1000),
  source text check (char_length(source) <= 80),
  consented_at timestamptz not null default now(),
  status public.waitlist_status not null default 'new',
  staff_note text check (char_length(staff_note) <= 2000),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index caregiver_waitlist_created on public.caregiver_waitlist (created_at desc);
create index caregiver_waitlist_state on public.caregiver_waitlist (state, status);

create trigger set_updated_at before update on public.caregiver_waitlist
  for each row execute function private.set_updated_at();

-- Who changed a row's status or note last.
create or replace function private.caregiver_waitlist_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.current_profile_id() is not null then
    new.updated_by := private.current_profile_id();
  end if;
  return new;
end;
$$;
create trigger caregiver_waitlist_stamp before update on public.caregiver_waitlist
  for each row execute function private.caregiver_waitlist_stamp();

alter table public.caregiver_waitlist enable row level security;

create policy "staff read waitlist" on public.caregiver_waitlist for select to authenticated using (private.is_staff());
create policy "staff update waitlist" on public.caregiver_waitlist for update to authenticated
  using (private.is_staff()) with check (private.is_staff());

-- Sign-ups come only through the app's server; staff update status and notes, and never delete.
revoke insert, delete on public.caregiver_waitlist from authenticated;
revoke all on public.caregiver_waitlist from anon;

comment on table public.caregiver_waitlist is
  'Caregivers who joined the waitlist on /join before applying. Staff work through it in /admin/waitlist.';
