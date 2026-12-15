-- Build step 6: matching.
-- The app filters and ranks caregivers for a request; a coordinator rings the top ones, marks who
-- confirmed, and sends the family 1 to 3 profiles. The family picks one, which creates the booking
-- (awaiting payment). Filters, scores and every send are checked here, not in the app.

-- ---------------------------------------------------------------------------
-- Settings and new columns
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, is_public, description)
values
  ('match_weights', '{"experience": 20, "distance": 20, "rating": 20, "completed": 15, "language": 15, "history": 10}', false,
   'Most points each part of the match score adds; they add up to 100. A caregiver with no ratings gets half the rating points.'),
  ('shortlist_max_send', '3', false,
   'Most caregiver profiles a family is sent for one request.')
on conflict (key) do nothing;

-- Languages spoken at home, for the language part of the score.
alter table public.care_recipients add column languages text[] not null default '{}';

-- Sensitive requests (special needs, overnight, live-in, postpartum) are reviewed before any profile is sent.
alter table public.booking_requests
  add column needs_review boolean not null default false,
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references public.profiles (id),
  add column review_note text not null default '';

update public.booking_requests r
set needs_review = coalesce((select s.needs_review from public.services s where s.code = r.service_code), false)
  or coalesce((select k.needs_review from public.packages k where k.code = r.package_code), false);

create or replace function private.booking_requests_set_review()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.needs_review := coalesce((select s.needs_review from public.services s where s.code = new.service_code), false)
    or coalesce((select k.needs_review from public.packages k where k.code = new.package_code), false);
  return new;
end;
$$;
create trigger booking_requests_set_review before insert on public.booking_requests
  for each row execute function private.booking_requests_set_review();

-- Staff matching work goes in the audit log too.
create trigger audit_row after insert or update or delete on public.shortlists
  for each row execute function private.audit_row();
create trigger audit_row after insert or update or delete on public.booking_requests
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Building blocks
-- ---------------------------------------------------------------------------
-- Great-circle distance in km, one decimal.
create or replace function private.distance_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns numeric
language sql immutable
set search_path = ''
as $$
  select round((6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )))::numeric, 1);
$$;

-- Every visit a request asks for. Hourly and shift requests are one visit; weekly and monthly
-- requests are a visit on each chosen weekday (Lagos time) between the start and the end.
create or replace function private.request_slots(p_request_id uuid)
returns table (slot_start timestamptz, slot_end timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select r.start_at, r.end_at
  from public.booking_requests r
  where r.id = p_request_id and r.schedule_rule is null
  union all
  select v.s, v.s + make_interval(mins => ((r.schedule_rule ->> 'hours_per_day')::numeric * 60)::integer)
  from public.booking_requests r
  cross join lateral generate_series(
    (r.start_at at time zone 'Africa/Lagos')::date, (r.end_at at time zone 'Africa/Lagos')::date, interval '1 day'
  ) d
  cross join lateral (
    select ((d::date + (r.schedule_rule ->> 'start_time')::time) at time zone 'Africa/Lagos') as s
  ) v
  where r.id = p_request_id
    and r.schedule_rule is not null
    and extract(dow from d)::integer in (select jsonb_array_elements_text(r.schedule_rule -> 'weekdays')::integer)
    and v.s >= r.start_at and v.s < r.end_at;
$$;

-- Is the caregiver free for this visit? Their weekly hours must cover all of it (split at Lagos
-- midnight), no day off may touch it, and no other active booking may come within the travel buffer.
create or replace function private.caregiver_free(p_caregiver_id uuid, p_start timestamptz, p_end timestamptz, p_buffer interval)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  with bounds as (
    select (p_start at time zone 'Africa/Lagos') as s, (p_end at time zone 'Africa/Lagos') as e
  ),
  parts as (
    select greatest(b.s, d) as ps, least(b.e, d + interval '1 day') as pe, d as day_start
    from bounds b
    cross join lateral generate_series(date_trunc('day', b.s), b.e - interval '1 microsecond', interval '1 day') d
  )
  select
    not exists (
      select 1 from parts p
      where not exists (
        select 1 from public.availability a
        where a.caregiver_id = p_caregiver_id
          and a.weekday = extract(dow from p.day_start)::integer
          and extract(epoch from a.start_time) <= extract(epoch from p.ps - p.day_start)
          and extract(epoch from a.end_time) >= extract(epoch from p.pe - p.day_start)
      )
    )
    and not exists (
      select 1 from public.availability_blocks ab, bounds b
      where ab.caregiver_id = p_caregiver_id
        and ab.starts_on <= (b.e - interval '1 microsecond')::date
        and ab.ends_on >= b.s::date
    )
    and not exists (
      select 1
      from public.bookings bk
      cross join lateral private.request_slots(bk.request_id) o
      where bk.caregiver_id = p_caregiver_id
        and bk.status in ('awaiting_payment', 'confirmed', 'in_progress')
        and o.slot_start < p_end + p_buffer
        and p_start < o.slot_end + p_buffer
    );
$$;

-- The ranked list for a request: every caregiver who passes all the filters, with a score out of
-- 100 and the reasons behind it. Callers check who may see it.
create or replace function private.match_rows(p_request_id uuid)
returns table (
  caregiver_id uuid, distance_km numeric, rating numeric, review_count integer, completed_count integer,
  score numeric, reasons jsonb
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  req public.booking_requests;
  rec public.care_recipients;
  lat double precision;
  lng double precision;
  w jsonb := coalesce(private.setting_json('match_weights'),
    '{"experience": 20, "distance": 20, "rating": 20, "completed": 15, "language": 15, "history": 10}');
  buffer interval := make_interval(mins => coalesce(private.setting_num('travel_buffer_minutes'), 60)::integer);
  c record;
  dist numeric;
  avg_rating numeric;
  n_reviews integer;
  n_done integer;
  n_family integer;
  spoken text[];
  pts numeric;
  total numeric;
  why jsonb;
begin
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null then
    return;
  end if;
  select * into rec from public.care_recipients where id = req.care_recipient_id;
  select coalesce(rec.lat, a.centre_lat), coalesce(rec.lng, a.centre_lng) into lat, lng
  from public.service_areas a where a.id = coalesce(rec.area_id, req.area_id);

  for c in
    select cg.id, cg.travel_radius_km, cg.years_experience, cg.languages,
           coalesce(cg.home_lat, ha.centre_lat) as home_lat, coalesce(cg.home_lng, ha.centre_lng) as home_lng
    from public.caregivers cg
    left join public.service_areas ha on ha.id = cg.home_area_id
    where cg.status = 'approved'
      and exists (select 1 from public.caregiver_services cs
                  where cs.caregiver_id = cg.id and cs.service_code = req.service_code and cs.status = 'approved')
      and rec.age_band = any (cg.age_groups)
      and not exists (select 1 from public.family_blocks fb
                      where fb.family_profile_id = req.family_profile_id and fb.caregiver_id = cg.id)
  loop
    if lat is null or c.home_lat is null then
      continue;
    end if;
    dist := private.distance_km(c.home_lat, c.home_lng, lat, lng);
    if dist > c.travel_radius_km then
      continue;
    end if;
    if exists (
      select 1 from private.request_slots(req.id) s
      where not private.caregiver_free(c.id, s.slot_start, s.slot_end, buffer)
    ) then
      continue;
    end if;

    select round(avg(rv.rating), 1), count(*) into avg_rating, n_reviews
    from public.reviews rv where rv.caregiver_id = c.id and rv.visible;
    select count(*), count(*) filter (where b.family_profile_id = req.family_profile_id) into n_done, n_family
    from public.bookings b where b.caregiver_id = c.id and b.status = 'completed';

    total := 0;
    why := '[]'::jsonb;

    pts := round(least(coalesce(c.years_experience, 0), 10) / 10.0 * (w ->> 'experience')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'experience', 'points', pts, 'text',
      case when coalesce(c.years_experience, 0) = 0 then 'Less than a year of caregiving experience'
           when c.years_experience = 1 then '1 year of caregiving experience'
           else c.years_experience || ' years of caregiving experience' end);

    pts := round(greatest(0, 1 - dist / greatest(c.travel_radius_km, 1)) * (w ->> 'distance')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'distance', 'points', pts, 'text',
      'About ' || dist || ' km away (travels up to ' || c.travel_radius_km || ' km)');

    if n_reviews > 0 then
      pts := round((avg_rating - 1) / 4.0 * (w ->> 'rating')::numeric, 1);
      why := why || jsonb_build_object('key', 'rating', 'points', pts, 'text',
        'Rated ' || avg_rating || ' out of 5 from ' || n_reviews || case when n_reviews = 1 then ' review' else ' reviews' end);
    else
      pts := round(0.5 * (w ->> 'rating')::numeric, 1);
      why := why || jsonb_build_object('key', 'rating', 'points', pts, 'text', 'No ratings yet');
    end if;
    total := total + pts;

    pts := round(least(n_done, 20) / 20.0 * (w ->> 'completed')::numeric, 1);
    total := total + pts;
    why := why || jsonb_build_object('key', 'completed', 'points', pts, 'text',
      case when n_done = 0 then 'No completed bookings yet'
           when n_done = 1 then '1 completed booking'
           else n_done || ' completed bookings' end);

    spoken := array(select l from unnest(c.languages) l where l = any (rec.languages));
    if coalesce(array_length(rec.languages, 1), 0) = 0 then
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text', 'Languages at home not given');
    elsif coalesce(array_length(spoken, 1), 0) > 0 then
      pts := (w ->> 'language')::numeric;
      why := why || jsonb_build_object('key', 'language', 'points', pts, 'text', 'Speaks ' || array_to_string(spoken, ', '));
    else
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text',
        'Does not speak ' || array_to_string(rec.languages, ' or '));
    end if;
    total := total + pts;

    if n_family > 0 then
      pts := (w ->> 'history')::numeric;
      total := total + pts;
      why := why || jsonb_build_object('key', 'history', 'points', pts, 'text',
        'Has cared for this family before (' || n_family || case when n_family = 1 then ' booking)' else ' bookings)' end);
    end if;

    caregiver_id := c.id;
    distance_km := dist;
    rating := avg_rating;
    review_count := n_reviews;
    completed_count := n_done;
    score := round(total, 1);
    reasons := why;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Coordinator functions (staff with two-step sign-in only)
-- ---------------------------------------------------------------------------
create or replace function private.require_staff()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Coordinators only' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.match_candidates(p_request_id uuid)
returns table (
  caregiver_id uuid, full_name text, phone text, home_area text, distance_km numeric, years_experience integer,
  languages text[], rating numeric, review_count integer, completed_count integer, score numeric, reasons jsonb,
  shortlist_id uuid
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  return query
    select m.caregiver_id, p.full_name, p.phone, ha.name, m.distance_km, cg.years_experience, cg.languages,
           m.rating, m.review_count, m.completed_count, m.score, m.reasons, sl.id
    from private.match_rows(p_request_id) m
    join public.caregivers cg on cg.id = m.caregiver_id
    join public.profiles p on p.id = cg.profile_id
    left join public.service_areas ha on ha.id = cg.home_area_id
    left join public.shortlists sl on sl.request_id = p_request_id and sl.caregiver_id = m.caregiver_id
    order by m.score desc, m.distance_km asc;
end;
$$;

create or replace function private.open_request_for_staff(p_request_id uuid)
returns public.booking_requests
language plpgsql stable security definer
set search_path = ''
as $$
declare
  req public.booking_requests;
begin
  perform private.require_staff();
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if req.status not in ('requested', 'shortlisted') then
    raise exception 'This request is closed' using errcode = 'P0001', hint = 'status';
  end if;
  return req;
end;
$$;

create or replace function public.add_to_shortlist(p_request_id uuid, p_caregiver_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
  m record;
  new_id uuid;
begin
  select * into m from private.match_rows(req.id) x where x.caregiver_id = p_caregiver_id;
  if m.caregiver_id is null then
    raise exception 'This caregiver does not pass the filters for this request' using errcode = 'P0001', hint = 'filters';
  end if;
  insert into public.shortlists (request_id, caregiver_id, score, reasons)
  values (req.id, p_caregiver_id, m.score, m.reasons)
  on conflict (request_id, caregiver_id) do update set score = excluded.score, reasons = excluded.reasons
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.remove_from_shortlist(p_shortlist_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  sl public.shortlists;
begin
  perform private.require_staff();
  select * into sl from public.shortlists where id = p_shortlist_id;
  if sl.id is null then
    raise exception 'Not on the shortlist' using errcode = 'P0002';
  end if;
  perform private.open_request_for_staff(sl.request_id);
  if sl.sent_to_family_at is not null then
    raise exception 'This profile was already sent to the family' using errcode = 'P0001', hint = 'sent';
  end if;
  delete from public.shortlists where id = sl.id;
end;
$$;

-- The coordinator rang the caregiver and they said yes (or took it back).
create or replace function public.confirm_shortlist_availability(p_shortlist_id uuid, p_confirmed boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  sl public.shortlists;
begin
  perform private.require_staff();
  select * into sl from public.shortlists where id = p_shortlist_id;
  if sl.id is null then
    raise exception 'Not on the shortlist' using errcode = 'P0002';
  end if;
  perform private.open_request_for_staff(sl.request_id);
  if sl.sent_to_family_at is not null and not p_confirmed then
    raise exception 'This profile was already sent to the family' using errcode = 'P0001', hint = 'sent';
  end if;
  update public.shortlists
  set availability_confirmed = p_confirmed,
      confirmed_by = case when p_confirmed then private.current_profile_id() end
  where id = sl.id;
end;
$$;

-- A coordinator has read the request, the recipient's details and passport, and is happy to match it.
create or replace function public.review_booking_request(p_request_id uuid, p_note text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
begin
  if length(trim(coalesce(p_note, ''))) < 10 then
    raise exception 'Write a short note on what you checked' using errcode = 'P0001', hint = 'note';
  end if;
  update public.booking_requests
  set reviewed_at = now(), reviewed_by = private.current_profile_id(), review_note = left(trim(p_note), 2000)
  where id = req.id;
end;
$$;

create or replace function public.send_shortlist(p_request_id uuid, p_shortlist_ids uuid[])
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
  max_send integer := coalesce(private.setting_num('shortlist_max_send'), 3)::integer;
  n_new integer := coalesce(array_length(p_shortlist_ids, 1), 0);
  n_sent integer;
  bad uuid;
begin
  if req.needs_review and req.reviewed_at is null then
    raise exception 'Review this request before sending any profile' using errcode = 'P0001', hint = 'review';
  end if;
  if exists (select 1 from public.shortlists s where s.request_id = req.id and s.chosen) then
    raise exception 'The family has already chosen' using errcode = 'P0001', hint = 'status';
  end if;
  if n_new = 0 then
    raise exception 'Choose at least one caregiver to send' using errcode = 'P0001', hint = 'count';
  end if;
  if (select count(*) from public.shortlists s where s.id = any (p_shortlist_ids) and s.request_id = req.id
      and s.sent_to_family_at is null) <> n_new then
    raise exception 'Choose caregivers on this shortlist who have not been sent yet' using errcode = 'P0001', hint = 'count';
  end if;
  select count(*) into n_sent from public.shortlists s where s.request_id = req.id and s.sent_to_family_at is not null;
  if n_sent + n_new > max_send then
    raise exception 'Send at most % profiles for a request', max_send using errcode = 'P0001', hint = 'count';
  end if;
  if exists (select 1 from public.shortlists s where s.id = any (p_shortlist_ids) and not s.availability_confirmed) then
    raise exception 'Confirm availability with each caregiver first' using errcode = 'P0001', hint = 'confirmed';
  end if;
  -- Things change between ringing and sending: check the filters again.
  select s.caregiver_id into bad from public.shortlists s
  where s.id = any (p_shortlist_ids)
    and s.caregiver_id not in (select m.caregiver_id from private.match_rows(req.id) m)
  limit 1;
  if bad is not null then
    raise exception 'A caregiver no longer passes the filters (booked elsewhere, day off or status change)'
      using errcode = 'P0001', hint = 'filters';
  end if;

  update public.shortlists set sent_to_family_at = now() where id = any (p_shortlist_ids);
  update public.booking_requests set status = 'shortlisted' where id = req.id;
  return n_sent + n_new;
end;
$$;

create or replace function public.mark_no_match(p_request_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
begin
  if length(trim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Tell the family why, in a sentence' using errcode = 'P0001', hint = 'reason';
  end if;
  update public.booking_requests set status = 'no_match', no_match_reason = left(trim(p_reason), 500) where id = req.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The family's side
-- ---------------------------------------------------------------------------
create or replace function private.family_side(p_request_id uuid)
returns public.booking_requests
language plpgsql stable security definer
set search_path = ''
as $$
declare
  req public.booking_requests;
begin
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null
     or not (req.family_profile_id = private.current_profile_id() or private.contact_can_manage(req.care_recipient_id)) then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  return req;
end;
$$;

-- The profiles sent for a request: first name, photo, approved services, experience, languages and
-- rating. Never the surname, phone, address or the coordinator's notes.
create or replace function public.request_shortlist(p_request_id uuid)
returns table (
  shortlist_id uuid, caregiver_id uuid, first_name text, photo_path text, services text[], years_experience integer,
  languages text[], bio text, rating numeric, review_count integer, chosen boolean
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.family_side(p_request_id);
begin
  return query
    select s.id, cg.id, split_part(trim(p.full_name), ' ', 1), cg.photo_path,
           array(select sv.name from public.caregiver_services cs join public.services sv on sv.code = cs.service_code
                 where cs.caregiver_id = cg.id and cs.status = 'approved' order by sv.sort_order),
           cg.years_experience, cg.languages, cg.bio,
           (select round(avg(rv.rating), 1) from public.reviews rv where rv.caregiver_id = cg.id and rv.visible),
           (select count(*)::integer from public.reviews rv where rv.caregiver_id = cg.id and rv.visible),
           s.chosen
    from public.shortlists s
    join public.caregivers cg on cg.id = s.caregiver_id
    join public.profiles p on p.id = cg.profile_id
    where s.request_id = req.id and s.sent_to_family_at is not null
    order by s.score desc;
end;
$$;

-- The family picks a caregiver. This makes the booking, waiting for payment; the amounts come
-- from the stored quote and the rate card, never from the browser.
create or replace function public.choose_caregiver(p_shortlist_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  sl public.shortlists;
  req public.booking_requests;
  pkg public.packages;
  fee_bps integer;
  commission_bps integer;
  commission bigint;
  assessment bigint;
  new_id uuid;
begin
  select * into sl from public.shortlists where id = p_shortlist_id;
  if sl.id is null or sl.sent_to_family_at is null then
    raise exception 'Caregiver not found' using errcode = 'P0002';
  end if;
  req := private.family_side(sl.request_id);
  if req.status <> 'shortlisted' then
    raise exception 'This request is no longer open' using errcode = 'P0001', hint = 'status';
  end if;
  if not exists (select 1 from private.match_rows(req.id) m where m.caregiver_id = sl.caregiver_id) then
    raise exception 'Sorry, this caregiver is no longer free for these times. Choose another, or a coordinator will contact you'
      using errcode = 'P0001', hint = 'unavailable';
  end if;

  if req.package_code is not null then
    select * into pkg from public.packages where code = req.package_code;
  end if;
  fee_bps := coalesce((private.setting_json('family_fee_bps') ->> case when req.is_diaspora then 'international' else 'local' end)::integer, 0);
  commission_bps := coalesce(pkg.commission_bps, (private.setting_json('commission_bps') ->> 'hourly')::integer, 0);
  commission := private.apply_bps(req.quoted_service_kobo, commission_bps);
  assessment := case
    when (req.is_diaspora or req.service_code = 'special_needs_companion')
     and not exists (select 1 from public.bookings b where b.family_profile_id = req.family_profile_id and b.assessment_fee_kobo > 0)
    then coalesce(private.setting_num('care_assessment_fee_kobo'), 0)::bigint
    else 0
  end;

  insert into public.bookings (
    request_id, caregiver_id, family_profile_id, care_recipient_id, status, start_at, end_at,
    service_kobo, fee_kobo, assessment_fee_kobo, commission_bps, commission_kobo, caregiver_net_kobo
  ) values (
    req.id, sl.caregiver_id, req.family_profile_id, req.care_recipient_id, 'awaiting_payment', req.start_at, req.end_at,
    req.quoted_service_kobo, private.apply_bps(req.quoted_service_kobo, fee_bps), assessment,
    commission_bps, commission, req.quoted_service_kobo - commission
  )
  returning id into new_id;
  update public.shortlists set chosen = true where id = sl.id;
  update public.booking_requests set status = 'booked' where id = req.id;
  return new_id;
end;
$$;

-- Families (and managing contacts) may open the photo of a caregiver sent to them, through a
-- short-lived signed link like every other file.
create or replace function private.can_see_caregiver_photo(p_folder text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shortlists s
    join public.booking_requests r on r.id = s.request_id
    where s.caregiver_id::text = p_folder and s.sent_to_family_at is not null
      and (r.family_profile_id = private.current_profile_id() or private.contact_can_manage(r.care_recipient_id))
  );
$$;

create policy "family reads photos of caregivers sent to them" on storage.objects
  for select to authenticated using (
    bucket_id = 'caregiver-photos' and private.can_see_caregiver_photo((storage.foldername(name))[1])
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.match_candidates(uuid) from public, anon;
revoke execute on function public.add_to_shortlist(uuid, uuid) from public, anon;
revoke execute on function public.remove_from_shortlist(uuid) from public, anon;
revoke execute on function public.confirm_shortlist_availability(uuid, boolean) from public, anon;
revoke execute on function public.review_booking_request(uuid, text) from public, anon;
revoke execute on function public.send_shortlist(uuid, uuid[]) from public, anon;
revoke execute on function public.mark_no_match(uuid, text) from public, anon;
revoke execute on function public.request_shortlist(uuid) from public, anon;
revoke execute on function public.choose_caregiver(uuid) from public, anon;
grant execute on function public.match_candidates(uuid) to authenticated;
grant execute on function public.add_to_shortlist(uuid, uuid) to authenticated;
grant execute on function public.remove_from_shortlist(uuid) to authenticated;
grant execute on function public.confirm_shortlist_availability(uuid, boolean) to authenticated;
grant execute on function public.review_booking_request(uuid, text) to authenticated;
grant execute on function public.send_shortlist(uuid, uuid[]) to authenticated;
grant execute on function public.mark_no_match(uuid, text) to authenticated;
grant execute on function public.request_shortlist(uuid) to authenticated;
grant execute on function public.choose_caregiver(uuid) to authenticated;
