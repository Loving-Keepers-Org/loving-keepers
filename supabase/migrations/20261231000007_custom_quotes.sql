-- Custom quotes: care that does not fit the daily, weekly or monthly plans (overnight care,
-- hospital stays, unusual schedules) is priced by a coordinator. The family gets an email, opens
-- the quote signed in with that email, and accepts or declines it. Accepting turns it into an
-- ordinary care request at the quoted price, so matching, choosing a caregiver and paying work as
-- they do for every other request.

create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined', 'withdrawn');

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name text not null default '' check (char_length(full_name) <= 120),
  conversation_id uuid references public.support_conversations (id) on delete set null,
  service_code text not null references public.services (code) on update cascade,
  title text not null check (char_length(trim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  start_date date not null,
  end_date date not null,
  start_time time not null,
  hours_per_day numeric(4,2) not null check (hours_per_day > 0 and hours_per_day <= 24),
  weekdays integer[] not null default '{0,1,2,3,4,5,6}'
    check (cardinality(weekdays) between 1 and 7 and weekdays <@ '{0,1,2,3,4,5,6}'::integer[]),
  price_kobo bigint not null check (price_kobo > 0 and price_kobo <= 10000000000),
  commission_bps integer not null default 2000 check (commission_bps between 0 and 5000),
  expires_on date not null,
  status public.quote_status not null default 'draft',
  sent_at timestamptz,
  responded_at timestamptz,
  decline_reason text check (char_length(decline_reason) <= 500),
  staff_note text not null default '' check (char_length(staff_note) <= 2000),
  family_profile_id uuid references public.profiles (id) on delete set null,
  request_id uuid references public.booking_requests (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date <= start_date + 366)
);
create index quotes_email on public.quotes (lower(email));
create index quotes_status on public.quotes (status, created_at desc);

create trigger quotes_set_updated_at before update on public.quotes
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.quotes
  for each row execute function private.audit_row();

alter table public.booking_requests add column quote_id uuid references public.quotes (id) on delete set null;
create unique index booking_requests_quote on public.booking_requests (quote_id) where quote_id is not null;

-- The signed-in person's email, as their profile holds it (copied from their verified sign-in).
create or replace function private.my_email()
returns text
language sql stable security definer
set search_path = ''
as $$
  select lower(nullif(trim(p.email), '')) from public.profiles p where p.id = private.current_profile_id();
$$;

alter table public.quotes enable row level security;
grant select, insert, update, delete on public.quotes to authenticated;
revoke all on public.quotes from anon;
grant all on public.quotes to service_role;

create policy "staff read quotes" on public.quotes
  for select to authenticated using ((select private.is_staff()));
-- Staff write drafts directly. Sending, withdrawing and the family's answer go through the
-- functions below, so a sent quote cannot be changed under the family.
create policy "staff add draft quotes" on public.quotes
  for insert to authenticated
  with check ((select private.is_staff()) and status = 'draft' and request_id is null and family_profile_id is null and sent_at is null);
create policy "staff edit draft quotes" on public.quotes
  for update to authenticated
  using ((select private.is_staff()) and status = 'draft')
  with check ((select private.is_staff()) and status = 'draft' and request_id is null and family_profile_id is null and sent_at is null);
create policy "staff delete draft quotes" on public.quotes
  for delete to authenticated using ((select private.is_staff()) and status = 'draft');
create policy "family reads quotes sent to them" on public.quotes
  for select to authenticated
  using (status <> 'draft' and (lower(email) = (select private.my_email()) or family_profile_id = (select private.current_profile_id())));

-- A quote is out of date once its expiry day has passed in Lagos.
create or replace function private.quote_expired(q public.quotes)
returns boolean
language sql stable
set search_path = ''
as $$
  select q.expires_on < (now() at time zone 'Africa/Lagos')::date;
$$;

-- Does the schedule have at least one care day?
create or replace function private.quote_has_days(q public.quotes)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from generate_series(q.start_date, q.end_date, interval '1 day') d
    where extract(dow from d)::integer = any (q.weekdays)
  );
$$;

-- Sends (or sends again) a quote by email. Staff only.
create or replace function public.send_quote(p_quote_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  perform private.require_staff();
  select * into q from public.quotes where id = p_quote_id for update;
  if q.id is null then
    raise exception 'Quote not found' using errcode = 'P0002';
  end if;
  if q.status not in ('draft', 'sent') then
    raise exception 'This quote has already been answered or withdrawn' using errcode = 'P0001', hint = 'status';
  end if;
  if private.quote_expired(q) then
    raise exception 'Set an expiry date from today on' using errcode = 'P0001', hint = 'expires_on';
  end if;
  if q.expires_on > q.start_date then
    raise exception 'The quote must expire on or before the day care starts' using errcode = 'P0001', hint = 'expires_on';
  end if;
  if (q.start_date + q.start_time) at time zone 'Africa/Lagos' <= now() then
    raise exception 'Choose a start in the future' using errcode = 'P0001', hint = 'start_date';
  end if;
  if not private.quote_has_days(q) then
    raise exception 'None of the chosen days falls between the start and end dates' using errcode = 'P0001', hint = 'weekdays';
  end if;
  if not exists (select 1 from public.services s where s.code = q.service_code and s.active) then
    raise exception 'Choose a service we offer' using errcode = 'P0001', hint = 'service_code';
  end if;

  update public.quotes set status = 'sent', sent_at = now() where id = q.id;
  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  values (
    null, 'email', 'quote_sent',
    jsonb_build_object(
      'to_first', split_part(trim(q.full_name), ' ', 1), 'quote_id', q.id, 'title', trim(q.title),
      'service', (select s.name from public.services s where s.code = q.service_code),
      'price_kobo', q.price_kobo, 'expires_on', q.expires_on, 'start_date', q.start_date),
    lower(trim(q.email)),
    'quote_sent:' || q.id || ':' || extract(epoch from now())::bigint
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

-- Takes back a sent quote that the family has not answered. Staff only.
create or replace function public.withdraw_quote(p_quote_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  perform private.require_staff();
  select * into q from public.quotes where id = p_quote_id for update;
  if q.id is null then
    raise exception 'Quote not found' using errcode = 'P0002';
  end if;
  if q.status <> 'sent' then
    raise exception 'Only a sent quote that has not been answered can be withdrawn' using errcode = 'P0001', hint = 'status';
  end if;
  update public.quotes set status = 'withdrawn' where id = q.id;
end;
$$;

-- The quote, if the signed-in family may answer it. Raises with a clear reason otherwise.
create or replace function private.open_quote_for_family(p_quote_id uuid)
returns public.quotes
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  if private.current_profile_id() is null then
    raise exception 'Sign in to answer this quote' using errcode = '42501';
  end if;
  select * into q from public.quotes where id = p_quote_id for update;
  if q.id is null or q.status = 'draft' or lower(q.email) is distinct from private.my_email() then
    raise exception 'Quote not found' using errcode = 'P0002';
  end if;
  if q.status = 'accepted' then
    raise exception 'You have already accepted this quote' using errcode = 'P0001', hint = 'status';
  end if;
  if q.status in ('declined', 'withdrawn') then
    raise exception 'This quote is closed. Contact us if you still need care' using errcode = 'P0001', hint = 'status';
  end if;
  if private.quote_expired(q) then
    raise exception 'This quote has expired. Contact us for a new one' using errcode = 'P0001', hint = 'expired';
  end if;
  return q;
end;
$$;

-- The family accepts: a care request is made for the person they choose, at the quoted price
-- and schedule, and coordinators are told as for any new request.
create or replace function public.accept_quote(p_quote_id uuid, p_recipient_id uuid, p_terms_accepted boolean default false)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
  r public.care_recipients;
  starts timestamptz;
  ends timestamptz;
  family_country text;
  new_id uuid;
begin
  q := private.open_quote_for_family(p_quote_id);
  if not coalesce(p_terms_accepted, false) then
    raise exception 'Confirm that you agree to the terms' using errcode = 'P0001', hint = 'terms';
  end if;

  select * into r from public.care_recipients where id = p_recipient_id;
  if r.id is null or r.archived_at is not null
     or not (r.family_profile_id = private.current_profile_id() or private.contact_can_manage(r.id)) then
    raise exception 'Choose who the care is for' using errcode = '42501';
  end if;
  if r.consent_recorded_at is null then
    raise exception 'Record consent for % first', r.name using errcode = 'P0001', hint = 'consent';
  end if;
  if r.area_id is null or not exists (select 1 from public.service_areas a where a.id = r.area_id and a.active) then
    raise exception 'We do not cover this area yet' using errcode = 'P0001', hint = 'area';
  end if;
  if coalesce(trim(r.address), '') = '' or coalesce(trim(r.emergency_contact_phone), '') = '' then
    raise exception 'Add the address and an emergency contact first' using errcode = 'P0001', hint = 'recipient';
  end if;
  if q.service_code = 'special_needs_companion' and not exists (
    select 1 from public.support_passports sp
    where sp.care_recipient_id = r.id and (trim(sp.communication) <> '' or trim(sp.routines) <> '')
  ) then
    raise exception 'Fill in the Special Needs Support Passport first' using errcode = 'P0001', hint = 'passport';
  end if;
  if (select count(*) from public.booking_requests b
      where b.family_profile_id = r.family_profile_id and b.status in ('requested', 'shortlisted')) >= 10 then
    raise exception 'You have 10 open requests. Wait for a coordinator or cancel one first'
      using errcode = 'P0001', hint = 'limit';
  end if;

  starts := (q.start_date + q.start_time) at time zone 'Africa/Lagos';
  if starts <= now() then
    raise exception 'The start date in this quote has passed. Contact us for a new one' using errcode = 'P0001', hint = 'expired';
  end if;
  -- The last care day's visit must fit before the end, as request_slots only counts visits that
  -- start before it.
  ends := ((q.end_date + q.start_time) at time zone 'Africa/Lagos') + make_interval(mins => (q.hours_per_day * 60)::integer);

  select p.country into family_country from public.profiles p where p.id = r.family_profile_id;

  insert into public.booking_requests (
    family_profile_id, care_recipient_id, service_code, package_code, area_id, start_at, end_at, hours,
    schedule_rule, duties, notes, quoted_service_kobo, is_diaspora, contact_method, terms_accepted_at, quote_id
  ) values (
    r.family_profile_id, r.id, q.service_code, null, r.area_id, starts, ends, q.hours_per_day,
    case when q.end_date > q.start_date then jsonb_build_object(
      'weekdays', to_jsonb(array(select distinct unnest(q.weekdays) order by 1)),
      'start_time', to_char(q.start_time, 'HH24:MI'), 'hours_per_day', q.hours_per_day)
    end,
    left(trim(q.title) || case when trim(q.description) <> '' then E'\n\n' || trim(q.description) else '' end, 2000),
    '',
    q.price_kobo, coalesce(family_country, 'NG') <> 'NG', 'email', now(), q.id
  )
  returning id into new_id;

  update public.quotes
  set status = 'accepted', responded_at = now(), request_id = new_id, family_profile_id = r.family_profile_id
  where id = q.id;
  return new_id;
end;
$$;

create or replace function public.decline_quote(p_quote_id uuid, p_reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  q := private.open_quote_for_family(p_quote_id);
  update public.quotes
  set status = 'declined', responded_at = now(), family_profile_id = private.current_profile_id(),
      decline_reason = nullif(left(trim(coalesce(p_reason, '')), 500), '')
  where id = q.id;
  perform private.enqueue_staff('quote_declined_staff',
    jsonb_build_object('quote_id', q.id, 'title', trim(q.title), 'name', q.full_name,
                       'reason', coalesce(nullif(left(trim(coalesce(p_reason, '')), 500), ''), '')),
    'quote_declined:' || q.id);
end;
$$;

-- choose_caregiver: unchanged apart from taking the caregiver's commission from the quote when
-- the request came from one.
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
  commission_bps := coalesce(
    (select q.commission_bps from public.quotes q where q.id = req.quote_id),
    pkg.commission_bps, (private.setting_json('commission_bps') ->> 'hourly')::integer, 0);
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

revoke execute on function private.my_email() from public, anon;
revoke execute on function private.open_quote_for_family(uuid) from public, anon, authenticated;
revoke execute on function private.quote_expired(public.quotes) from public, anon;
revoke execute on function private.quote_has_days(public.quotes) from public, anon;
revoke execute on function public.send_quote(uuid) from public, anon;
revoke execute on function public.withdraw_quote(uuid) from public, anon;
revoke execute on function public.accept_quote(uuid, uuid, boolean) from public, anon;
revoke execute on function public.decline_quote(uuid, text) from public, anon;
grant execute on function private.my_email() to authenticated;
grant execute on function public.send_quote(uuid) to authenticated;
grant execute on function public.withdraw_quote(uuid) to authenticated;
grant execute on function public.accept_quote(uuid, uuid, boolean) to authenticated;
grant execute on function public.decline_quote(uuid, text) to authenticated;
