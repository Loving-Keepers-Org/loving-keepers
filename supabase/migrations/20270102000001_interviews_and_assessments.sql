-- Interview bookings and scored assessments for caregiver applicants.
--
-- 1. caregiver_interviews: staff book one interview (with the practical assessment) per applicant.
--    The caregiver is emailed and texted when it is booked, moved or cancelled, and reminded the
--    day before. The caregiver can see their own booking on their dashboard; only staff change it.
-- 2. caregiver_checks.scores: the interview and practical scoring sheet behind a recorded result,
--    so a pass or fail can always be explained. Staff only, like the rest of the checks table.

begin;

-- ---------------------------------------------------------------------------
-- 1. Interview bookings
-- ---------------------------------------------------------------------------
create table public.caregiver_interviews (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  starts_at timestamptz not null,
  mode text not null check (mode in ('in_person', 'video')),
  -- The address for an interview in person, or the video call link.
  place text not null check (char_length(btrim(place)) between 3 and 300),
  -- What to bring and anything else the caregiver should know. They see this.
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.caregiver_interviews is 'Interview and practical assessment bookings for caregiver applicants. One scheduled booking per applicant.';
create unique index caregiver_interviews_one_scheduled on public.caregiver_interviews (caregiver_id) where status = 'scheduled';
create index caregiver_interviews_upcoming on public.caregiver_interviews (starts_at) where status = 'scheduled';

create trigger set_updated_at before update on public.caregiver_interviews
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.caregiver_interviews
  for each row execute function private.audit_row();

-- Who booked it comes from the session, never the form.
create or replace function private.stamp_interview()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() and tg_op = 'INSERT' then
    new.created_by := private.current_profile_id();
  end if;
  return new;
end;
$$;
create trigger stamp_interview before insert on public.caregiver_interviews
  for each row execute function private.stamp_interview();

alter table public.caregiver_interviews enable row level security;
create policy "caregiver reads own interviews" on public.caregiver_interviews
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "staff read interviews" on public.caregiver_interviews
  for select to authenticated using ((select private.is_staff()));
create policy "staff book interviews" on public.caregiver_interviews
  for insert to authenticated with check ((select private.is_staff()));
create policy "staff change interviews" on public.caregiver_interviews
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
grant select, insert, update on public.caregiver_interviews to authenticated;

-- Messages to the caregiver when a booking is made, moved or cancelled.
create or replace function private.interview_payload(r public.caregiver_interviews)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object('interview_id', r.id, 'start_at', r.starts_at, 'mode', r.mode, 'place', r.place, 'details', r.details);
$$;

create or replace function private.notify_interviews()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  who uuid := private.caregiver_profile(new.caregiver_id);
  stamp text := extract(epoch from clock_timestamp())::bigint::text;
begin
  if tg_op = 'INSERT' then
    if new.status = 'scheduled' then
      perform private.enqueue(who, 'interview_scheduled', private.interview_payload(new), 'interview_scheduled:' || new.id);
    end if;
  elsif new.status = 'cancelled' and old.status = 'scheduled' then
    perform private.enqueue(who, 'interview_cancelled', private.interview_payload(old), 'interview_cancelled:' || new.id);
  elsif new.status = 'scheduled' and (new.starts_at, new.mode, new.place, new.details) is distinct from (old.starts_at, old.mode, old.place, old.details) then
    perform private.enqueue(who, 'interview_scheduled', private.interview_payload(new) || jsonb_build_object('changed', true),
      'interview_scheduled:' || new.id || ':' || stamp);
  end if;
  return new;
end;
$$;
create trigger notify_interviews after insert or update on public.caregiver_interviews
  for each row execute function private.notify_interviews();

-- Reminders: the visit reminders as before, plus one the day before each interview. Runs every
-- five minutes; the dedupe key holds the start time, so a moved interview gets a fresh reminder.
create or replace function public.enqueue_reminders()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
  kind text;
  pl jsonb;
  iv public.caregiver_interviews;
begin
  for r in
    select b.id as booking_id, b.family_profile_id, b.caregiver_id, sl.slot_start, sl.slot_end
    from public.bookings b
    join public.offers o on o.booking_id = b.id and o.status = 'accepted'
    cross join lateral private.request_slots(b.request_id) sl
    where b.status in ('confirmed', 'in_progress')
      and sl.slot_start > now() and sl.slot_start <= now() + interval '24 hours'
      and not exists (select 1 from public.visits v where v.booking_id = b.id and v.slot_start = sl.slot_start)
  loop
    kind := case when r.slot_start > now() + interval '2 hours' then 'reminder_24h' else 'reminder_2h' end;
    pl := private.booking_payload(r.booking_id) || jsonb_build_object('slot_start', r.slot_start, 'slot_end', r.slot_end);
    perform private.enqueue(private.caregiver_profile(r.caregiver_id), kind, pl || jsonb_build_object('side', 'caregiver'),
      kind || ':' || r.booking_id || ':' || extract(epoch from r.slot_start)::bigint);
    perform private.enqueue(r.family_profile_id, kind, pl || jsonb_build_object('side', 'family'),
      kind || ':' || r.booking_id || ':' || extract(epoch from r.slot_start)::bigint);
    n := n + 1;
  end loop;

  -- Interviews starting in the next 24 hours, unless the booking (or change) message went out in
  -- the last 6 hours: a fresh confirmation doesn't need a reminder straight after it.
  for iv in
    select i.* from public.caregiver_interviews i
    where i.status = 'scheduled'
      and i.starts_at > now() + interval '1 hour' and i.starts_at <= now() + interval '24 hours'
      and i.updated_at < now() - interval '6 hours'
  loop
    perform private.enqueue(private.caregiver_profile(iv.caregiver_id), 'interview_reminder', private.interview_payload(iv),
      'interview_reminder:' || iv.id || ':' || extract(epoch from iv.starts_at)::bigint);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Scoring sheets on checks
-- ---------------------------------------------------------------------------
alter table public.caregiver_checks
  add column scores jsonb check (scores is null or (jsonb_typeof(scores) = 'object' and pg_column_size(scores) <= 65536));
comment on column public.caregiver_checks.scores is 'Interview or practical scoring sheet behind this result (see src/lib/admin/assessment.ts). Staff only.';

commit;
