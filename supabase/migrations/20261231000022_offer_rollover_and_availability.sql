-- Fewer refunds (decided 31 December 2026):
--
-- 1. Booking windows: care the team reviews first needs 72 hours' notice (everyday care keeps the
--    24-hour minimum), and nothing can be booked more than 90 days ahead.
-- 2. Offers: a caregiver has 4 hours to answer, and no offer runs into the last 12 hours before the
--    start, which are kept for the team.
-- 3. Roll-over: when the caregiver on an everyday-care booking declines or lets the offer lapse, the
--    next caregiver on the family's list is offered it, at the same price. When the list runs out,
--    or the booking is within the team's 12 hours, or it needed review, the team is alerted and
--    the family told we are finding someone. Nothing is cancelled or refunded automatically.
-- 4. Availability preview: the booking flow can ask how many caregivers are free before sending,
--    and get the nearest times when someone is.
--
-- Matching itself is unchanged: match_rows now builds its inputs from the request and calls
-- match_core, which the preview calls with the family's draft instead.

-- Where a caregiver is paid from the Loving Keepers balance (used in 20261231000023): a Paystack
-- transfer recipient. Matching needs to know whether a caregiver can be paid in the current mode.
alter table public.caregivers add column paystack_recipient_code text;

-- Only server code may set it, like the other bank fields.
create or replace function private.guard_caregivers()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.profile_id is distinct from old.profile_id then
    raise exception 'caregivers.profile_id cannot change' using errcode = '42501';
  end if;
  if not (private.is_privileged() or private.in_trusted_rpc()) and (
       new.status is distinct from old.status
    or new.reliability_strikes is distinct from old.reliability_strikes
    or new.agreement_version is distinct from old.agreement_version
    or new.agreement_accepted_at is distinct from old.agreement_accepted_at
    or new.application_submitted_at is distinct from old.application_submitted_at
    or new.paystack_subaccount_code is distinct from old.paystack_subaccount_code
    or new.paystack_recipient_code is distinct from old.paystack_recipient_code
    or new.bank_name is distinct from old.bank_name
    or new.account_last4 is distinct from old.account_last4
  ) then
    raise exception 'this caregiver field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.caregiver_payable(p_caregiver_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case when coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment') = 'split_at_payment'
              then c.paystack_subaccount_code is not null
              else c.paystack_recipient_code is not null end
  from public.caregivers c where c.id = p_caregiver_id;
$$;

insert into public.settings (key, value, is_public, description) values
  ('review_lead_time_hours', '72', true, 'Hours of notice for care the team reviews first (sensitive care, care packages).'),
  ('max_advance_days', '90', true, 'How many days ahead a family can book.'),
  ('admin_reserve_hours', '12', false, 'Hours before the start kept for the team: no offer to a caregiver runs into them.')
on conflict (key) do nothing;
update public.settings set value = '4' where key = 'offer_response_hours';

-- ---------------------------------------------------------------------------
-- 1. Booking windows (runs after booking_requests_set_review, so needs_review is known)
-- ---------------------------------------------------------------------------
create or replace function private.booking_requests_start_window()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  review_lead numeric := coalesce(private.setting_num('review_lead_time_hours'), 72);
  max_days numeric := coalesce(private.setting_num('max_advance_days'), 90);
begin
  -- A custom quote's dates were agreed with the team.
  if new.quote_id is not null then
    return new;
  end if;
  if new.needs_review and new.start_at < now() + make_interval(hours => review_lead::integer) then
    raise exception 'This care is reviewed by our team first, so it can start at least % hours from now', review_lead
      using errcode = 'P0001', hint = 'start';
  end if;
  if new.start_at > now() + make_interval(days => max_days::integer) then
    raise exception 'Choose a start within the next % days', max_days using errcode = 'P0001', hint = 'start';
  end if;
  return new;
end;
$$;
create trigger booking_requests_start_window before insert on public.booking_requests
  for each row execute function private.booking_requests_start_window();

-- ---------------------------------------------------------------------------
-- 2. Offer deadline: the response window, but never into the team's reserve, and at least an hour
-- ---------------------------------------------------------------------------
create or replace function private.offer_expiry(p_start timestamptz)
returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  select least(p_start, greatest(
    now() + interval '1 hour',
    least(now() + make_interval(mins => (coalesce(private.setting_num('offer_response_hours'), 4) * 60)::integer),
          p_start - make_interval(hours => coalesce(private.setting_num('admin_reserve_hours'), 12)::integer))));
$$;

-- ---------------------------------------------------------------------------
-- Matching core (the body of match_rows, with its inputs as arguments)
-- ---------------------------------------------------------------------------
create or replace function private.match_core(
  p_service_code text, p_family uuid, p_age_band public.age_band, p_lat double precision, p_lng double precision,
  p_languages text[], p_slots tstzrange[]
)
returns table (
  caregiver_id uuid, distance_km numeric, rating numeric, review_count integer, completed_count integer,
  score numeric, reasons jsonb
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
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
  if p_lat is null or p_lng is null or coalesce(array_length(p_slots, 1), 0) = 0 then
    return;
  end if;

  for c in
    select cg.id, cg.travel_radius_km, cg.years_experience, cg.languages,
           coalesce(cg.home_lat, ha.centre_lat) as home_lat, coalesce(cg.home_lng, ha.centre_lng) as home_lng
    from public.caregivers cg
    left join public.service_areas ha on ha.id = cg.home_area_id
    where cg.status = 'approved'
      -- Approved for the service, or for every service a care package includes.
      and not exists (select 1 from unnest(private.service_parts(p_service_code)) part
                      where not exists (select 1 from public.caregiver_services cs
                                        where cs.caregiver_id = cg.id and cs.service_code = part and cs.status = 'approved'))
      and (p_age_band is null or p_age_band = any (cg.age_groups))
      and not exists (select 1 from public.family_blocks fb
                      where fb.family_profile_id = p_family and fb.caregiver_id = cg.id)
      -- Only caregivers who can be paid: a Paystack subaccount in split_at_payment mode, a transfer
      -- recipient when Loving Keepers pays from its balance.
      and private.caregiver_payable(cg.id)
  loop
    if c.home_lat is null then
      continue;
    end if;
    dist := private.distance_km(c.home_lat, c.home_lng, p_lat, p_lng);
    if dist > c.travel_radius_km then
      continue;
    end if;
    if exists (
      select 1 from unnest(p_slots) s
      where not private.caregiver_free(c.id, lower(s), upper(s), buffer)
    ) then
      continue;
    end if;

    select round(avg(rv.rating), 1), count(*) into avg_rating, n_reviews
    from public.reviews rv where rv.caregiver_id = c.id and rv.visible;
    select count(*), count(*) filter (where b.family_profile_id = p_family) into n_done, n_family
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

    spoken := array(select l from unnest(c.languages) l where l = any (p_languages));
    if coalesce(array_length(p_languages, 1), 0) = 0 then
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text', 'Languages at home not given');
    elsif coalesce(array_length(spoken, 1), 0) > 0 then
      pts := (w ->> 'language')::numeric;
      why := why || jsonb_build_object('key', 'language', 'points', pts, 'text', 'Speaks ' || array_to_string(spoken, ', '));
    else
      pts := 0;
      why := why || jsonb_build_object('key', 'language', 'points', 0, 'text',
        'Does not speak ' || array_to_string(p_languages, ' or '));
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
begin
  select * into req from public.booking_requests where id = p_request_id;
  if req.id is null then
    return;
  end if;
  select * into rec from public.care_recipients where id = req.care_recipient_id;
  select coalesce(rec.lat, a.centre_lat), coalesce(rec.lng, a.centre_lng) into lat, lng
  from public.service_areas a where a.id = coalesce(rec.area_id, req.area_id);
  return query
    select * from private.match_core(
      req.service_code, req.family_profile_id, rec.age_band, lat, lng, rec.languages,
      array(select tstzrange(s.slot_start, s.slot_end) from private.request_slots(req.id) s));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Roll-over and the team's alert
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column caregiver_search_since timestamptz,
  add column caregiver_search_urgent_at timestamptz;
comment on column public.bookings.caregiver_search_since is
  'When the team was alerted that nobody on the list took this booking; cleared when a new offer goes out.';

-- A new offer (from the roll-over or an admin replacing the caregiver) ends the search.
create or replace function private.offers_end_search()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.bookings set caregiver_search_since = null, caregiver_search_urgent_at = null
  where id = new.booking_id and caregiver_search_since is not null;
  return new;
end;
$$;
create trigger offers_end_search after insert on public.offers
  for each row execute function private.offers_end_search();

create or replace function private.booking_payload(p_booking_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('booking_id', b.id, 'service', s.name, 'recipient', split_part(trim(cr.name), ' ', 1),
                            'start_at', b.start_at, 'caregiver_first', split_part(trim(p.full_name), ' ', 1),
                            'paid', b.status = 'confirmed')
  from public.bookings b
  join public.booking_requests r on r.id = b.request_id
  join public.services s on s.code = r.service_code
  join public.care_recipients cr on cr.id = b.care_recipient_id
  join public.caregivers cg on cg.id = b.caregiver_id
  join public.profiles p on p.id = cg.profile_id
  where b.id = p_booking_id;
$$;

-- Runs every few minutes (from the notify job): closes lapsed offers, then for each upcoming booking
-- whose offer closed without an answer or with a decline, offers it to the next caregiver on the
-- list or alerts the team. A second, urgent alert goes out 3 hours before the start.
create or replace function public.sweep_offers()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  reserve interval := make_interval(hours => coalesce(private.setting_num('admin_reserve_hours'), 12)::integer);
  split boolean := coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment') = 'split_at_payment';
  bk public.bookings;
  req public.booking_requests;
  nxt_id uuid;
  nxt_cg uuid;
  n integer := 0;
begin
  perform private.expire_offers();

  for bk in
    select b.* from public.bookings b
    where b.status in ('awaiting_payment', 'confirmed') and b.start_at > now()
      and b.caregiver_search_since is null
      and exists (select 1 from public.offers o where o.booking_id = b.id)
      and not exists (select 1 from public.offers o where o.booking_id = b.id and o.status in ('sent', 'accepted'))
    order by b.start_at
    for update skip locked
  loop
    select * into req from public.booking_requests where id = bk.request_id;
    nxt_id := null;
    nxt_cg := null;
    -- Only everyday care rolls over, outside the team's reserve, and never once a split payment has
    -- already sent the first caregiver's share to their account.
    if not req.needs_review and req.quote_id is null and now() < bk.start_at - reserve
       and not (split and bk.status = 'confirmed') then
      select s.id, s.caregiver_id into nxt_id, nxt_cg
      from public.shortlists s
      where s.request_id = bk.request_id and s.sent_to_family_at is not null
        and not exists (select 1 from public.offers o where o.booking_id = bk.id and o.caregiver_id = s.caregiver_id)
        and s.caregiver_id in (select m.caregiver_id from private.match_rows(bk.request_id) m)
      order by s.score desc
      limit 1;
    end if;

    if nxt_cg is not null then
      update public.shortlists set chosen = false where request_id = bk.request_id and caregiver_id = bk.caregiver_id;
      update public.shortlists set chosen = true where id = nxt_id;
      update public.bookings set caregiver_id = nxt_cg where id = bk.id;
      update public.payouts set caregiver_id = nxt_cg where booking_id = bk.id and status not in ('released', 'failed');
      insert into public.offers (booking_id, caregiver_id, expires_at)
      values (bk.id, nxt_cg, private.offer_expiry(bk.start_at));
      perform private.enqueue(bk.family_profile_id, 'caregiver_changed', private.booking_payload(bk.id),
        'caregiver_changed:' || bk.id || ':' || nxt_cg);
    else
      update public.bookings set caregiver_search_since = now() where id = bk.id;
      perform private.enqueue_staff('booking_needs_caregiver', private.booking_payload(bk.id),
        'needs_caregiver:' || bk.id || ':' || extract(epoch from now())::bigint);
      perform private.enqueue(bk.family_profile_id, 'finding_caregiver', private.booking_payload(bk.id),
        'finding_caregiver:' || bk.id || ':' || extract(epoch from now())::bigint);
    end if;
    n := n + 1;
  end loop;

  for bk in
    select b.* from public.bookings b
    where b.caregiver_search_since is not null and b.caregiver_search_urgent_at is null
      and b.status in ('awaiting_payment', 'confirmed')
      and b.start_at > now() and b.start_at <= now() + interval '3 hours'
    for update skip locked
  loop
    update public.bookings set caregiver_search_urgent_at = now() where id = bk.id;
    perform private.enqueue_staff('booking_needs_caregiver_urgent', private.booking_payload(bk.id),
      'needs_caregiver_urgent:' || bk.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Availability preview for the booking flow (no account needed)
-- ---------------------------------------------------------------------------
-- The visits a draft would have, the same way create_booking_request and request_slots work them out.
create or replace function private.draft_slots(p_package_code text, p_start timestamptz, p_weekdays integer[])
returns tstzrange[]
language plpgsql stable security definer
set search_path = ''
as $$
declare
  pkg public.packages;
  ends timestamptz;
  start_time time := (p_start at time zone 'Africa/Lagos')::time;
begin
  select * into pkg from public.packages where code = p_package_code and active;
  if pkg.id is null then
    return '{}';
  end if;
  if pkg.kind = 'shift' then
    return array[tstzrange(p_start, p_start + make_interval(mins => (pkg.hours * 60)::integer))];
  end if;
  ends := case when pkg.kind = 'weekly' then p_start + interval '7 days' else p_start + interval '1 month' end;
  return array(
    select tstzrange(v.s, v.s + make_interval(mins => (pkg.hours * 60)::integer))
    from generate_series((p_start at time zone 'Africa/Lagos')::date, (ends at time zone 'Africa/Lagos')::date, interval '1 day') d
    cross join lateral (select ((d::date + start_time) at time zone 'Africa/Lagos') as s) v
    where extract(dow from d)::integer = any (coalesce(p_weekdays, '{}'))
      and v.s >= p_start and v.s < ends
    order by v.s);
end;
$$;

-- How many caregivers are free for a draft and, when nobody is, the nearest times when someone is:
-- other start times that day, then the same time on the following days. Only counts, never who.
create or replace function public.caregiver_availability(
  p_service_code text, p_package_code text, p_area_id uuid, p_lat double precision, p_lng double precision,
  p_age_band text, p_start_date date, p_start_time time, p_weekdays integer[] default null
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  review boolean;
  lead_hours numeric;
  earliest timestamptz;
  latest timestamptz;
  lat double precision;
  lng double precision;
  band public.age_band;
  starts timestamptz;
  free integer;
  alt jsonb := '[]'::jsonb;
  t time;
  d date;
  s timestamptz;
  k integer;
begin
  select sv.needs_review into review from public.services sv where sv.code = p_service_code and sv.active;
  if review is null or p_start_date is null or p_start_time is null then
    return null;
  end if;
  select coalesce(p_lat, a.centre_lat), coalesce(p_lng, a.centre_lng) into lat, lng
  from public.service_areas a where a.id = p_area_id and a.active;
  if lat is null then
    return null;
  end if;
  band := case when p_age_band in ('infant', 'child', 'teen', 'adult', 'older_adult') then p_age_band::public.age_band end;
  lead_hours := case when review then coalesce(private.setting_num('review_lead_time_hours'), 72)
                     else coalesce(private.setting_num('min_lead_time_hours'), 24) end;
  earliest := now() + make_interval(hours => lead_hours::integer);
  latest := now() + make_interval(days => coalesce(private.setting_num('max_advance_days'), 90)::integer);

  starts := (p_start_date + p_start_time) at time zone 'Africa/Lagos';
  select count(*) into free
  from private.match_core(p_service_code, private.current_profile_id(), band, lat, lng, null,
                          private.draft_slots(p_package_code, starts, p_weekdays));

  if free = 0 then
    -- Other start times the same day, nearest first.
    for t in
      select make_time(h, 0, 0) from generate_series(7, 18) h
      where make_time(h, 0, 0) <> p_start_time order by abs(extract(epoch from make_time(h, 0, 0) - p_start_time))
    loop
      s := (p_start_date + t) at time zone 'Africa/Lagos';
      continue when s < earliest or s > latest;
      select count(*) into k from private.match_core(p_service_code, private.current_profile_id(), band, lat, lng, null,
                                                     private.draft_slots(p_package_code, s, p_weekdays));
      if k > 0 then
        alt := alt || jsonb_build_object('date', p_start_date, 'time', to_char(t, 'HH24:MI'), 'free', k);
        exit when jsonb_array_length(alt) >= 3;
      end if;
    end loop;
    -- The same time on the next 14 days.
    for d in select (p_start_date + i) from generate_series(1, 14) i loop
      exit when jsonb_array_length(alt) >= 6;
      s := (d + p_start_time) at time zone 'Africa/Lagos';
      continue when s < earliest or s > latest;
      select count(*) into k from private.match_core(p_service_code, private.current_profile_id(), band, lat, lng, null,
                                                     private.draft_slots(p_package_code, s, p_weekdays));
      if k > 0 then
        alt := alt || jsonb_build_object('date', d, 'time', to_char(p_start_time, 'HH24:MI'), 'free', k);
      end if;
    end loop;
  end if;

  return jsonb_build_object('free', free, 'review', review, 'alternatives', alt);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function private.match_core(text, uuid, public.age_band, double precision, double precision, text[], tstzrange[]) from public, anon, authenticated;
revoke execute on function private.draft_slots(text, timestamptz, integer[]) from public, anon, authenticated;
revoke execute on function private.booking_payload(uuid) from public, anon, authenticated;
revoke execute on function private.caregiver_payable(uuid) from public, anon, authenticated;
revoke execute on function public.sweep_offers() from public, anon, authenticated;
grant execute on function public.sweep_offers() to service_role;
revoke execute on function public.caregiver_availability(text, text, uuid, double precision, double precision, text, date, time, integer[]) from public;
grant execute on function public.caregiver_availability(text, text, uuid, double precision, double precision, text, date, time, integer[]) to anon, authenticated;
