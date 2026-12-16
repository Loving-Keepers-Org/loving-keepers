-- Build step 8: shift day. Offers inbox, today view, check-in and check-out with time and location,
-- incident and emergency alerts.
--
-- Offers: when the family chooses a caregiver, the booking gets an offer. The caregiver sees the area,
-- duties, hours, their pay, transport, cancellation terms and the coordinator's number, and accepts
-- or declines with a reason. A coordinator can record an answer given by phone. Check-in needs an
-- accepted offer and a paid booking.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description)
values
  ('offer_response_hours', '12', false,
   'Hours a caregiver has to accept or decline an offer (never later than the start).'),
  ('check_in_early_minutes', '60', false,
   'How long before a visit starts the caregiver may check in.'),
  ('check_in_distance_flag_m', '500', false,
   'Check-ins or check-outs further than this from the recipient''s saved location are shown to coordinators.'),
  ('coordinator_phone', '""', false,
   'Phone number caregivers and families call to reach a coordinator. Shown on offers and the emergency screen.'),
  ('emergency_number', '"112"', true,
   'National emergency number shown on the emergency screen.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
alter table public.visits
  add column slot_start timestamptz,
  add column slot_end timestamptz,
  add column check_in_distance_m integer,
  add column check_out_distance_m integer;
create unique index visits_one_per_slot on public.visits (booking_id, slot_start) where slot_start is not null;

create index on public.offers (caregiver_id, status);
create unique index offers_one_open on public.offers (booking_id) where status in ('sent', 'accepted');

-- Who an alert went to and whether it was delivered: coordinators see this beside the issue.
alter table public.issues
  add column lat double precision,
  add column lng double precision,
  add column alerts jsonb not null default '[]';

drop trigger if exists audit_row on public.offers;
create trigger audit_row after insert or update or delete on public.offers
  for each row execute function private.audit_row();
drop trigger if exists audit_row on public.visits;
create trigger audit_row after insert or update or delete on public.visits
  for each row execute function private.audit_row();
drop trigger if exists audit_row on public.issues;
create trigger audit_row after insert or update or delete on public.issues
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Offers follow the booking
-- ---------------------------------------------------------------------------
create or replace function private.offer_expiry(p_start timestamptz)
returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  select least(now() + make_interval(mins => (coalesce(private.setting_num('offer_response_hours'), 12) * 60)::integer), p_start);
$$;

create or replace function private.bookings_offer()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'awaiting_payment' then
    insert into public.offers (booking_id, caregiver_id, expires_at)
    values (new.id, new.caregiver_id, private.offer_expiry(new.start_at));
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.offers set status = 'expired', responded_at = coalesce(responded_at, now())
    where booking_id = new.id and status = 'sent';
  end if;
  return new;
end;
$$;
create trigger bookings_offer after insert or update of status on public.bookings
  for each row execute function private.bookings_offer();

-- Offers past their time are expired whenever anyone looks.
create or replace function private.expire_offers()
returns void
language sql security definer
set search_path = ''
as $$
  update public.offers set status = 'expired' where status = 'sent' and expires_at is not null and expires_at <= now();
$$;

-- Cancellation terms in words, from the settings, so the offer never disagrees with the rules.
create or replace function private.cancellation_terms_text()
returns text
language sql stable security definer
set search_path = ''
as $$
  select string_agg(
    case when (r ->> 'min_hours_before')::numeric > 0
      then 'Family cancels ' || (r ->> 'min_hours_before') || '+ hours before: you get '
      else 'Family cancels later, or is not there: you get ' end
    || ((r ->> 'caregiver_share_bps')::numeric / 100)::numeric(5, 0) || '% of the care price',
    '. ' order by (r ->> 'min_hours_before')::numeric desc)
    || '. If you cancel or do not come, the family is refunded in full and you get a reliability strike.'
  from jsonb_array_elements(private.setting_json('cancellation_rules') -> 'family') r;
$$;

-- The caregiver's inbox. No recipient name or address: only the area, until the booking is paid
-- and the offer accepted (then the today view shows the address).
create or replace function public.my_offers()
returns table (
  offer_id uuid, booking_id uuid, status public.offer_status, expires_at timestamptz, responded_at timestamptz,
  decline_reason text, booking_status public.booking_status, service_name text, area_name text, age_band public.age_band,
  start_at timestamptz, end_at timestamptz, visits integer, hours_per_visit numeric, weekdays integer[],
  duties text, pay_kobo bigint, transport_kobo bigint, transport_at_cost boolean, cancellation_terms text, coordinator_phone text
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
  perform private.expire_offers();
  return query
  select o.id, b.id, o.status, o.expires_at, o.responded_at, o.decline_reason, b.status, s.name, a.name, cr.age_band,
         b.start_at, b.end_at,
         (select count(*)::integer from private.request_slots(r.id)),
         coalesce((r.schedule_rule ->> 'hours_per_day')::numeric, r.hours),
         case when r.schedule_rule ? 'weekdays'
              then array(select jsonb_array_elements_text(r.schedule_rule -> 'weekdays')::integer) end,
         r.duties, b.caregiver_net_kobo, b.transport_kobo, s.transport_at_cost,
         private.cancellation_terms_text(),
         nullif(private.setting_json('coordinator_phone') #>> '{}', '')
  from public.offers o
  join public.bookings b on b.id = o.booking_id
  join public.booking_requests r on r.id = b.request_id
  join public.services s on s.code = r.service_code
  join public.care_recipients cr on cr.id = b.care_recipient_id
  left join public.service_areas a on a.id = cr.area_id
  where o.caregiver_id = me
  order by (o.status = 'sent') desc, b.start_at;
end;
$$;

create or replace function private.answer_offer(p_offer_id uuid, p_accept boolean, p_reason text, p_by_staff boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  o public.offers;
begin
  perform private.expire_offers();
  select * into o from public.offers where id = p_offer_id for update;
  if o.id is null or (not p_by_staff and o.caregiver_id is distinct from private.current_caregiver_id()) then
    raise exception 'Offer not found' using errcode = 'P0002';
  end if;
  if o.status = 'expired' then
    raise exception 'This offer has closed. Call the coordinator if you can still do it' using errcode = 'P0001', hint = 'status';
  end if;
  if o.status <> 'sent' then
    raise exception 'You already answered this offer' using errcode = 'P0001', hint = 'status';
  end if;
  if not p_accept and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say why you cannot take it' using errcode = 'P0001', hint = 'reason';
  end if;
  update public.offers
  set status = case when p_accept then 'accepted'::public.offer_status else 'declined'::public.offer_status end,
      decline_reason = case when p_accept then null else left(trim(p_reason), 500) end,
      responded_at = now()
  where id = o.id;
end;
$$;

create or replace function public.respond_to_offer(p_offer_id uuid, p_accept boolean, p_reason text default '')
returns void
language sql security definer
set search_path = ''
as $$
  select private.answer_offer(p_offer_id, p_accept, p_reason, false);
$$;

-- A caregiver answered by phone.
create or replace function public.record_offer_answer(p_offer_id uuid, p_accept boolean, p_reason text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  perform private.answer_offer(p_offer_id, p_accept, coalesce(nullif(trim(p_reason), ''), case when p_accept then '' else 'Declined by phone' end), true);
end;
$$;

-- After an expiry or a decline the coordinator may send the same booking to the same caregiver again.
create or replace function public.reopen_offer(p_booking_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  new_id uuid;
begin
  perform private.require_staff();
  perform private.expire_offers();
  select * into bk from public.bookings where id = p_booking_id;
  if bk.id is null then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status not in ('awaiting_payment', 'confirmed') or bk.start_at <= now() then
    raise exception 'This booking can no longer be offered' using errcode = 'P0001', hint = 'status';
  end if;
  if exists (select 1 from public.offers o where o.booking_id = bk.id and o.status in ('sent', 'accepted')) then
    raise exception 'There is already an open or accepted offer' using errcode = 'P0001', hint = 'status';
  end if;
  insert into public.offers (booking_id, caregiver_id, expires_at)
  values (bk.id, bk.caregiver_id, private.offer_expiry(bk.start_at))
  returning id into new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Today view
-- ---------------------------------------------------------------------------
-- The caregiver's visits from p_from to p_to on bookings they accepted. Address, notes and the
-- emergency contact only once the booking is paid.
create or replace function public.my_shifts(p_from timestamptz, p_to timestamptz)
returns table (
  booking_id uuid, booking_status public.booking_status, slot_start timestamptz, slot_end timestamptz,
  visit_id uuid, check_in_at timestamptz, check_out_at timestamptz,
  service_name text, area_name text, recipient_first_name text, age_band public.age_band,
  address text, lat double precision, lng double precision, health_notes text, mobility_notes text, routines text,
  emergency_contact_name text, emergency_contact_phone text, duties text, paid boolean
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
         r.duties, live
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
-- Check-in and check-out
-- ---------------------------------------------------------------------------
create or replace function private.metres_from_home(p_booking_id uuid, p_lat double precision, p_lng double precision)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select case when p_lat is null or p_lng is null or cr.lat is null or cr.lng is null then null
              else round(6371000 * 2 * asin(sqrt(
                power(sin(radians(cr.lat - p_lat) / 2), 2)
                + cos(radians(p_lat)) * cos(radians(cr.lat)) * power(sin(radians(cr.lng - p_lng) / 2), 2))))::integer end
  from public.bookings b join public.care_recipients cr on cr.id = b.care_recipient_id
  where b.id = p_booking_id;
$$;

create or replace function public.check_in(p_booking_id uuid, p_slot_start timestamptz, p_lat double precision, p_lng double precision)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  sl record;
  early numeric := coalesce(private.setting_num('check_in_early_minutes'), 60);
  new_id uuid;
begin
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null or bk.caregiver_id is distinct from private.current_caregiver_id() then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.offers o where o.booking_id = bk.id and o.status = 'accepted') then
    raise exception 'Accept the offer first' using errcode = 'P0001', hint = 'offer';
  end if;
  if bk.status not in ('confirmed', 'in_progress') then
    raise exception 'This booking is not paid yet. Do not start until the coordinator confirms it' using errcode = 'P0001', hint = 'status';
  end if;
  select * into sl from private.request_slots(bk.request_id) s where s.slot_start = p_slot_start;
  if sl.slot_start is null then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  if now() < sl.slot_start - make_interval(mins => early::integer) then
    raise exception 'You can check in from % minutes before the start', early using errcode = 'P0001', hint = 'time';
  end if;
  if now() > sl.slot_end then
    raise exception 'This visit has ended. Call the coordinator' using errcode = 'P0001', hint = 'time';
  end if;
  if exists (select 1 from public.visits v where v.booking_id = bk.id and v.check_in_at is not null and v.check_out_at is null) then
    raise exception 'Check out of your current visit first' using errcode = 'P0001', hint = 'open';
  end if;
  if exists (select 1 from public.visits v where v.booking_id = bk.id and v.slot_start = p_slot_start) then
    raise exception 'You already checked in for this visit' using errcode = 'P0001', hint = 'done';
  end if;

  insert into public.visits (booking_id, slot_start, slot_end, check_in_at, check_in_lat, check_in_lng, check_in_distance_m)
  values (bk.id, sl.slot_start, sl.slot_end, now(), p_lat, p_lng, private.metres_from_home(bk.id, p_lat, p_lng))
  returning id into new_id;
  if bk.status = 'confirmed' then
    update public.bookings set status = 'in_progress' where id = bk.id;
  end if;
  return new_id;
end;
$$;

create or replace function public.check_out(p_visit_id uuid, p_lat double precision, p_lng double precision, p_note text default '')
returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visits;
  bk public.bookings;
  expected integer;
  done integer;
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
  update public.visits
  set check_out_at = greatest(now(), v.check_in_at + interval '1 second'), check_out_lat = p_lat, check_out_lng = p_lng,
      check_out_distance_m = private.metres_from_home(bk.id, p_lat, p_lng),
      caregiver_note = left(trim(coalesce(p_note, '')), 2000)
  where id = v.id;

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
-- Incidents and emergencies
-- ---------------------------------------------------------------------------
-- Either side of a paid booking: the assigned caregiver, the family, or a care circle member who
-- manages bookings. Returns who to alert; the server sends the messages and records the result.
create or replace function public.raise_alert(
  p_booking_id uuid, p_kind text, p_description text, p_lat double precision default null, p_lng double precision default null
)
returns table (
  issue_id uuid, raised_by_role text, raised_by_name text, recipient_first_name text, area_name text, service_name text,
  caregiver_name text, emergency_contact_name text, emergency_contact_phone text, coordinator_phone text, emergency_number text
)
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  is_cg boolean;
  is_family boolean;
  new_id uuid;
begin
  if p_kind not in ('incident', 'emergency') then
    raise exception 'Choose incident or emergency' using errcode = 'P0001', hint = 'kind';
  end if;
  select * into bk from public.bookings where id = p_booking_id;
  -- coalesce: a null caregiver id (a family account) must mean "no", not "unknown".
  is_cg := coalesce(bk.id is not null and bk.caregiver_id = private.current_caregiver_id(), false);
  is_family := coalesce(bk.id is not null and private.booking_visible_to_family_side(bk.id), false);
  if bk.id is null or not (is_cg or is_family) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if not private.is_live_booking_status(bk.status) then
    raise exception 'This booking is not active. Call the coordinator' using errcode = 'P0001', hint = 'status';
  end if;
  if p_kind = 'incident' and length(trim(coalesce(p_description, ''))) < 5 then
    raise exception 'Say what happened' using errcode = 'P0001', hint = 'description';
  end if;

  insert into public.issues (booking_id, raised_by, type, severity, description, lat, lng)
  values (bk.id, private.current_profile_id(), p_kind::public.issue_type,
          case when p_kind = 'emergency' then 'critical'::public.issue_severity else 'high'::public.issue_severity end,
          coalesce(nullif(left(trim(p_description), 2000), ''), 'Emergency button pressed'), p_lat, p_lng)
  returning id into new_id;

  return query
  select new_id, case when is_cg then 'caregiver' else 'family' end, me.full_name,
         split_part(trim(cr.name), ' ', 1), a.name, s.name, cgp.full_name,
         cr.emergency_contact_name, cr.emergency_contact_phone,
         nullif(private.setting_json('coordinator_phone') #>> '{}', ''),
         coalesce(private.setting_json('emergency_number') #>> '{}', '112')
  from public.care_recipients cr
  join public.booking_requests r on r.id = bk.request_id
  join public.services s on s.code = r.service_code
  join public.caregivers c on c.id = bk.caregiver_id
  join public.profiles cgp on cgp.id = c.profile_id
  join public.profiles me on me.id = private.current_profile_id()
  left join public.service_areas a on a.id = cr.area_id
  where cr.id = bk.care_recipient_id;
end;
$$;

-- The server records who it alerted (service role only: the alert result is not the caller's to edit).
create or replace function public.record_alerts(p_issue_id uuid, p_alerts jsonb)
returns void
language sql security definer
set search_path = ''
as $$
  update public.issues set alerts = coalesce(p_alerts, '[]') where id = p_issue_id;
$$;

-- Numbers for the emergency screen.
create or replace function public.contact_numbers()
returns table (coordinator_phone text, emergency_number text)
language sql stable security definer
set search_path = ''
as $$
  select nullif(private.setting_json('coordinator_phone') #>> '{}', ''),
         coalesce(private.setting_json('emergency_number') #>> '{}', '112')
  where auth.uid() is not null;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.my_offers() from public, anon;
revoke execute on function public.respond_to_offer(uuid, boolean, text) from public, anon;
revoke execute on function public.record_offer_answer(uuid, boolean, text) from public, anon;
revoke execute on function public.reopen_offer(uuid) from public, anon;
revoke execute on function public.my_shifts(timestamptz, timestamptz) from public, anon;
revoke execute on function public.check_in(uuid, timestamptz, double precision, double precision) from public, anon;
revoke execute on function public.check_out(uuid, double precision, double precision, text) from public, anon;
revoke execute on function public.raise_alert(uuid, text, text, double precision, double precision) from public, anon;
revoke execute on function public.record_alerts(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.contact_numbers() from public, anon;
grant execute on function public.my_offers() to authenticated;
grant execute on function public.respond_to_offer(uuid, boolean, text) to authenticated;
grant execute on function public.record_offer_answer(uuid, boolean, text) to authenticated;
grant execute on function public.reopen_offer(uuid) to authenticated;
grant execute on function public.my_shifts(timestamptz, timestamptz) to authenticated;
grant execute on function public.check_in(uuid, timestamptz, double precision, double precision) to authenticated;
grant execute on function public.check_out(uuid, double precision, double precision, text) to authenticated;
grant execute on function public.raise_alert(uuid, text, text, double precision, double precision) to authenticated;
grant execute on function public.record_alerts(uuid, jsonb) to service_role;
grant execute on function public.contact_numbers() to authenticated;
