-- Opening new areas when there are caregivers to serve them.
--
-- 1. Service areas get a state, and a recruiting stage: a recruiting area accepts caregiver
--    applications before it opens to families (active). Booking requests still need an active area.
-- 2. care_waitlist: families who need care where we don't work yet. They join from the booking form
--    through the app's server (service role, rate limited); staff read them on /admin/areas and
--    email them when an area opens.
-- 3. area_ready_caregivers: how many approved caregivers an area needs before it opens to families.

alter table public.service_areas
  add column state text check (state is null or char_length(state) <= 60),
  add column recruiting boolean not null default false;

update public.service_areas set state = 'Lagos' where state is null and city = 'Lagos';

drop policy "public reads active areas" on public.service_areas;
create policy "public reads open and recruiting areas" on public.service_areas
  for select to anon, authenticated using (active or recruiting or (select private.is_staff()));

insert into public.settings (key, value, is_public, description)
values ('area_ready_caregivers', '3', false,
        'Approved caregivers an area needs before it opens to families. Below this, /admin/areas marks open areas as thin.')
on conflict (key) do nothing;

create type public.care_waitlist_status as enum ('waiting', 'notified', 'closed');

create table public.care_waitlist (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email text not null check (char_length(email) between 3 and 200),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  state text not null check (char_length(state) <= 60),
  area text not null check (char_length(btrim(area)) between 2 and 120),
  service_code text references public.services (code) on update cascade on delete set null,
  lat double precision,
  lng double precision,
  consented_at timestamptz not null default now(),
  status public.care_waitlist_status not null default 'waiting',
  notified_area_id uuid references public.service_areas (id) on delete set null,
  notified_at timestamptz,
  staff_note text check (char_length(staff_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One entry per email and state: joining again updates it.
create unique index care_waitlist_email_state on public.care_waitlist (lower(email), state);
create index care_waitlist_state on public.care_waitlist (state, status);

create trigger set_updated_at before update on public.care_waitlist
  for each row execute function private.set_updated_at();

alter table public.care_waitlist enable row level security;
create policy "staff read the care waitlist" on public.care_waitlist for select to authenticated using ((select private.is_staff()));
create policy "staff update the care waitlist" on public.care_waitlist for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- Families join only through the app's server; staff update status and notes, and never delete.
grant select, update on public.care_waitlist to authenticated;
revoke insert, delete on public.care_waitlist from authenticated;
revoke all on public.care_waitlist from anon;
grant all on public.care_waitlist to service_role;

comment on table public.care_waitlist is
  'Families who asked for care where Loving Keepers does not work yet. Staff see demand by state on /admin/areas.';
