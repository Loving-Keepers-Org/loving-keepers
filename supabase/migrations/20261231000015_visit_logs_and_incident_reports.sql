-- Structured visit logs (required at check-out) and structured incident reports.
-- The codes match src/lib/validation/visit-log.ts; keep both in step.

-- ---------------------------------------------------------------------------
-- Visit logs: one per visit, written by check_out_with_log
-- ---------------------------------------------------------------------------
create table public.visit_logs (
  visit_id uuid primary key references public.visits (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  tasks text[] not null check (cardinality(tasks) between 1 and 30 and tasks <@ array[
    'washing', 'dressing', 'toileting', 'nappies', 'meals', 'feeding', 'drinks', 'medicine_reminder', 'mobility',
    'repositioning', 'company', 'activities', 'play', 'homework', 'school_run', 'sleep', 'baby_care', 'mother_support',
    'tidying', 'laundry', 'errands', 'appointment']::text[]),
  ate text not null check (ate in ('good', 'fair', 'poor', 'none', 'not_applicable')),
  drank text not null check (drank in ('good', 'fair', 'poor', 'none', 'not_applicable')),
  mood text not null check (mood in ('good', 'okay', 'low', 'upset', 'unwell')),
  medicine text not null check (medicine in ('taken', 'refused', 'not_due', 'not_applicable')),
  changed boolean not null,
  change_details text not null default '' check (char_length(change_details) <= 2000),
  summary text not null check (char_length(summary) between 30 and 4000),
  follow_up text not null default '' check (char_length(follow_up) <= 1000),
  had_incident boolean not null,
  needs_attention boolean generated always as (
    had_incident or changed or mood in ('upset', 'unwell') or ate in ('poor', 'none') or drank in ('poor', 'none') or medicine = 'refused'
  ) stored,
  created_at timestamptz not null default now(),
  check (not changed or char_length(change_details) >= 10)
);
create index on public.visit_logs (booking_id);
create index visit_logs_attention on public.visit_logs (created_at) where needs_attention;

-- ---------------------------------------------------------------------------
-- Incident reports: the structured detail of an issue of type 'incident'
-- ---------------------------------------------------------------------------
create table public.incident_reports (
  issue_id uuid primary key references public.issues (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  category text not null check (category in (
    'fall', 'injury', 'illness', 'medicine', 'behaviour', 'safeguarding', 'missing', 'property', 'caregiver_safety', 'near_miss', 'other')),
  occurred_at timestamptz not null,
  location text not null check (char_length(location) between 2 and 200),
  what_happened text not null check (char_length(what_happened) between 30 and 4000),
  injured boolean not null,
  injury_details text not null default '' check (char_length(injury_details) <= 2000),
  action_taken text not null check (char_length(action_taken) between 10 and 2000),
  told text[] not null default '{}' check (told <@ array['family', 'emergency_services', 'doctor', 'coordinator']::text[]),
  witnesses text not null default '' check (char_length(witnesses) <= 500),
  created_at timestamptz not null default now(),
  check (not injured or char_length(injury_details) >= 5)
);
create index on public.incident_reports (booking_id);

alter table public.visit_logs enable row level security;
alter table public.incident_reports enable row level security;

-- Same readers as visits: the family side, care circle members who can view the booking, the caregiver and staff.
-- Written only through the functions below.
create policy "family side, caregiver, circle, or staff read visit logs" on public.visit_logs
  for select to authenticated using (
    private.booking_visible_to_family_side(booking_id)
    or private.booking_assigned_to_me(booking_id)
    or private.contact_can_view_booking(booking_id)
    or (select private.is_staff())
  );
create policy "family side, caregiver, circle, or staff read incident reports" on public.incident_reports
  for select to authenticated using (
    private.booking_visible_to_family_side(booking_id)
    or private.booking_assigned_to_me(booking_id)
    or private.contact_can_view_booking(booking_id)
    or (select private.is_staff())
  );

revoke all on public.visit_logs, public.incident_reports from anon, authenticated;
grant select on public.visit_logs, public.incident_reports to authenticated;
-- No update or delete for anyone but the service role: a log or report is a record of what was said at the time.

-- ---------------------------------------------------------------------------
-- Check-out now needs the visit log
-- ---------------------------------------------------------------------------
create or replace function public.check_out(p_visit_id uuid, p_lat double precision, p_lng double precision, p_note text default '')
returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
begin
  raise exception 'Refresh the page and fill in the visit log to check out' using errcode = 'P0001', hint = 'log';
end;
$$;

create or replace function public.check_out_with_log(
  p_visit_id uuid, p_lat double precision, p_lng double precision,
  p_tasks text[], p_ate text, p_drank text, p_mood text, p_medicine text,
  p_changed boolean, p_change_details text, p_summary text, p_follow_up text, p_had_incident boolean
)
returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visits;
  bk public.bookings;
  expected integer;
  done integer;
  log public.visit_logs;
  summary text := left(trim(coalesce(p_summary, '')), 4000);
  details text := left(trim(coalesce(p_change_details, '')), 2000);
begin
  select * into v from public.visits where id = p_visit_id for update;
  if v.id is null then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  select * into bk from public.bookings where id = v.booking_id for update;
  if bk.caregiver_id is distinct from private.current_caregiver_id() then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  if v.check_out_at is not null then
    raise exception 'You already checked out' using errcode = 'P0001', hint = 'done';
  end if;
  if coalesce(cardinality(p_tasks), 0) = 0 then
    raise exception 'Tick at least one thing you did' using errcode = 'P0001', hint = 'tasks';
  end if;
  if char_length(summary) < 30 then
    raise exception 'Write at least 30 characters about the visit' using errcode = 'P0001', hint = 'summary';
  end if;
  if p_changed and char_length(details) < 10 then
    raise exception 'Say what was different' using errcode = 'P0001', hint = 'changeDetails';
  end if;
  if p_had_incident and not exists (
    select 1 from public.incident_reports ir
    where ir.booking_id = bk.id and (ir.visit_id = v.id or ir.created_at >= v.check_in_at)
  ) then
    raise exception 'Fill in the incident report before you check out' using errcode = 'P0001', hint = 'hadIncident';
  end if;

  begin
    insert into public.visit_logs (visit_id, booking_id, tasks, ate, drank, mood, medicine, changed, change_details, summary, follow_up, had_incident)
    values (v.id, bk.id, (select array_agg(distinct t) from unnest(p_tasks) t), p_ate, p_drank, p_mood, p_medicine,
            coalesce(p_changed, false), case when p_changed then details else '' end, summary,
            left(trim(coalesce(p_follow_up, '')), 1000), coalesce(p_had_incident, false))
    returning * into log;
  exception when check_violation or not_null_violation then
    raise exception 'Answer every question in the visit log' using errcode = 'P0001', hint = 'log';
  end;

  -- The summary is also the note the family sees in the check-out message.
  update public.visits
  set check_out_at = greatest(now(), v.check_in_at + interval '1 second'), check_out_lat = p_lat, check_out_lng = p_lng,
      check_out_distance_m = private.metres_from_home(bk.id, p_lat, p_lng),
      caregiver_note = summary
  where id = v.id;

  if log.needs_attention then
    perform private.enqueue_staff('visit_log_flagged_staff',
      private.booking_payload(bk.id) || jsonb_build_object(
        'visit_id', v.id, 'ate', log.ate, 'drank', log.drank, 'mood', log.mood, 'medicine', log.medicine,
        'changed', log.changed, 'change_details', log.change_details, 'had_incident', log.had_incident, 'summary', log.summary),
      'visit_log_flagged:' || v.id);
  end if;

  select count(*) into expected from private.request_slots(bk.request_id);
  select count(*) into done from public.visits x where x.booking_id = bk.id and x.check_out_at is not null;
  if done >= expected and bk.status = 'in_progress' then
    update public.bookings
    set status = 'review_window',
        review_window_ends_at = now() + make_interval(mins => (coalesce(private.setting_num('review_window_hours'), 24) * 60)::integer)
    where id = bk.id
    returning status into bk.status;
  end if;
  return bk.status;
end;
$$;

-- ---------------------------------------------------------------------------
-- Incident reports, by the assigned caregiver, while the booking is live
-- ---------------------------------------------------------------------------
-- Opens an issue of type 'incident' with the report attached and tells the family side by message.
-- Returns who to alert at once; the server sends those messages and records the result (as raise_alert).
create or replace function public.file_incident_report(
  p_booking_id uuid, p_visit_id uuid, p_category text, p_occurred_at timestamptz, p_where text, p_what text,
  p_injured boolean, p_injury_details text, p_action text, p_told text[], p_witnesses text, p_severity text,
  p_lat double precision default null, p_lng double precision default null
)
returns table (
  issue_id uuid, severity public.issue_severity, raised_by_role text, raised_by_name text, recipient_first_name text, area_name text,
  service_name text, caregiver_name text, emergency_contact_name text, emergency_contact_phone text, coordinator_phone text, emergency_number text
)
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  sev public.issue_severity;
  new_id uuid;
  what text := left(trim(coalesce(p_what, '')), 4000);
  injury text := left(trim(coalesce(p_injury_details, '')), 2000);
  who uuid;
begin
  select * into bk from public.bookings where id = p_booking_id;
  if bk.id is null or bk.caregiver_id is distinct from private.current_caregiver_id() then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if not private.is_live_booking_status(bk.status) then
    raise exception 'This booking is not active. Call the coordinator' using errcode = 'P0001', hint = 'status';
  end if;
  if p_visit_id is not null and not exists (select 1 from public.visits v where v.id = p_visit_id and v.booking_id = bk.id) then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  if p_severity not in ('low', 'medium', 'high') then
    raise exception 'Choose how serious it is' using errcode = 'P0001', hint = 'severity';
  end if;
  if p_occurred_at is null or p_occurred_at > now() + interval '5 minutes' then
    raise exception 'The time it happened cannot be in the future' using errcode = 'P0001', hint = 'occurredAt';
  end if;
  if p_occurred_at < bk.start_at - interval '1 day' then
    raise exception 'The time it happened is before this booking started' using errcode = 'P0001', hint = 'occurredAt';
  end if;
  if char_length(what) < 30 then
    raise exception 'Describe what happened in at least 30 characters' using errcode = 'P0001', hint = 'what';
  end if;
  if p_injured and char_length(injury) < 5 then
    raise exception 'Say who was hurt and how' using errcode = 'P0001', hint = 'injuryDetails';
  end if;

  -- Injuries, safeguarding concerns and missing people are always serious.
  sev := case when p_injured or p_category in ('safeguarding', 'missing') then 'high' else p_severity end::public.issue_severity;

  insert into public.issues (booking_id, raised_by, type, severity, description, lat, lng)
  values (bk.id, private.current_profile_id(), 'incident', sev, left(what, 2000), p_lat, p_lng)
  returning id into new_id;

  begin
    insert into public.incident_reports (issue_id, booking_id, visit_id, category, occurred_at, location, what_happened, injured,
                                         injury_details, action_taken, told, witnesses)
    values (new_id, bk.id, p_visit_id, p_category, p_occurred_at, left(trim(coalesce(p_where, '')), 200), what, coalesce(p_injured, false),
            case when p_injured then injury else '' end, left(trim(coalesce(p_action, '')), 2000),
            coalesce((select array_agg(distinct t) from unnest(p_told) t), '{}'), left(trim(coalesce(p_witnesses, '')), 500));
  exception when check_violation or not_null_violation then
    raise exception 'Answer every question in the incident report' using errcode = 'P0001', hint = 'report';
  end;

  -- The family side hears by message; the text carries no details of what happened.
  for who in select private.update_recipients(bk.id) loop
    perform private.enqueue(who, 'incident_reported', private.booking_payload(bk.id) || jsonb_build_object('issue_id', new_id, 'serious', sev = 'high'),
      'incident_reported:' || new_id);
  end loop;

  return query
  select new_id, sev, 'caregiver'::text, me.full_name,
         split_part(trim(cr.name), ' ', 1), a.name, s.name, me.full_name,
         cr.emergency_contact_name, cr.emergency_contact_phone,
         nullif(private.setting_json('coordinator_phone') #>> '{}', ''),
         coalesce(private.setting_json('emergency_number') #>> '{}', '112')
  from public.care_recipients cr
  join public.booking_requests r on r.id = bk.request_id
  join public.services s on s.code = r.service_code
  join public.profiles me on me.id = private.current_profile_id()
  left join public.service_areas a on a.id = cr.area_id
  where cr.id = bk.care_recipient_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Today view: add the service code, so the visit log offers the right tasks
-- ---------------------------------------------------------------------------
drop function public.my_shifts(timestamptz, timestamptz);
create function public.my_shifts(p_from timestamptz, p_to timestamptz)
returns table (
  booking_id uuid, booking_status public.booking_status, slot_start timestamptz, slot_end timestamptz,
  visit_id uuid, check_in_at timestamptz, check_out_at timestamptz,
  service_name text, area_name text, recipient_first_name text, age_band public.age_band,
  address text, lat double precision, lng double precision, health_notes text, mobility_notes text, routines text,
  emergency_contact_name text, emergency_contact_phone text, duties text, paid boolean, service_code text
)
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.current_caregiver_id();
begin
  if me is null then
    raise exception 'Caregivers only' using errcode = '42501';
  end if;
  return query
  select b.id, b.status, sl.slot_start, sl.slot_end, v.id, v.check_in_at, v.check_out_at,
         s.name, a.name, split_part(trim(cr.name), ' ', 1), cr.age_band,
         case when live then cr.address end, case when live then cr.lat end, case when live then cr.lng end,
         case when live then cr.health_notes end, case when live then cr.mobility_notes end, case when live then cr.routines end,
         case when live then cr.emergency_contact_name end, case when live then cr.emergency_contact_phone end,
         r.duties, live, s.code
  from public.bookings b
  join public.offers o on o.booking_id = b.id and o.status = 'accepted' and o.caregiver_id = me
  join public.booking_requests r on r.id = b.request_id
  join public.services s on s.code = r.service_code
  join public.care_recipients cr on cr.id = b.care_recipient_id
  left join public.service_areas a on a.id = cr.area_id
  cross join lateral (select private.is_live_booking_status(b.status) as live) l
  cross join lateral private.request_slots(r.id) sl
  left join public.visits v on v.booking_id = b.id and v.slot_start = sl.slot_start
  where b.caregiver_id = me
    and b.status not in ('cancelled', 'completed')
    and sl.slot_end >= p_from and sl.slot_start < p_to
  order by sl.slot_start;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.my_shifts(timestamptz, timestamptz) from public, anon;
grant execute on function public.my_shifts(timestamptz, timestamptz) to authenticated;
revoke execute on function public.check_out_with_log(uuid, double precision, double precision, text[], text, text, text, text, boolean, text, text, text, boolean) from public, anon;
grant execute on function public.check_out_with_log(uuid, double precision, double precision, text[], text, text, text, text, boolean, text, text, text, boolean) to authenticated;
revoke execute on function public.file_incident_report(uuid, uuid, text, timestamptz, text, text, boolean, text, text, text[], text, text, double precision, double precision) from public, anon;
grant execute on function public.file_incident_report(uuid, uuid, text, timestamptz, text, text, boolean, text, text, text[], text, text, double precision, double precision) to authenticated;
