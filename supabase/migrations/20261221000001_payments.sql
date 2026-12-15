-- Build step 7: payments.
-- Checkout prepares a payment row with the server's amounts; the Paystack webhook, after checking
-- the signature and calling verify, records the charge here, which confirms the booking and opens
-- the caregiver's payout record. Refunds follow the cancellation rules. A daily job checks Paystack
-- against our records and flags differences. Only the service role (webhook, cron) records money
-- coming in; coordinators create refunds; families only start checkout.

-- ---------------------------------------------------------------------------
-- Matching: in split mode, only caregivers with a payout (sub)account
-- ---------------------------------------------------------------------------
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
      -- In split_at_payment mode the caregiver's share is paid straight to their Paystack subaccount,
      -- so only caregivers with one can be matched.
      and (coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment') <> 'split_at_payment'
           or cg.paystack_subaccount_code is not null)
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
-- Tables and access
-- ---------------------------------------------------------------------------
-- Differences found between Paystack and our records, for an admin to look into.
create table public.reconciliation_flags (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'missing_payment', 'amount_mismatch', 'not_in_paystack', 'card_country', 'extra_payment', 'refund_failed'
  )),
  paystack_reference text,
  payment_id uuid references public.payments (id),
  booking_id uuid references public.bookings (id),
  details jsonb not null default '{}',
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  resolution_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index reconciliation_flags_once on public.reconciliation_flags (kind, coalesce(paystack_reference, ''), coalesce(booking_id::text, ''));
create trigger set_updated_at before update on public.reconciliation_flags
  for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.reconciliation_flags
  for each row execute function private.audit_row();
alter table public.reconciliation_flags enable row level security;
revoke all on public.reconciliation_flags from anon;
create policy "staff read and resolve money flags" on public.reconciliation_flags
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- The family that booked (or a contact who manages bookings) can see payments and refunds, not
-- only the person who paid.
create policy "booking family reads payments" on public.payments
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_id
            and (b.family_profile_id = (select private.current_profile_id()) or private.contact_can_manage(b.care_recipient_id)))
  );
create policy "booking family reads refunds" on public.refunds
  for select to authenticated using (
    exists (select 1 from public.payments p join public.bookings b on b.id = p.booking_id
            where p.id = payment_id
              and (b.family_profile_id = (select private.current_profile_id()) or private.contact_can_manage(b.care_recipient_id)))
  );

alter table public.payments
  add column international_fee boolean not null default false,
  add column confirms_booking boolean not null default false; -- the payment that confirmed the booking
alter table public.refunds add column kind text not null default 'other' check (kind in ('family', 'caregiver', 'other'));

-- ---------------------------------------------------------------------------
-- Checkout
-- ---------------------------------------------------------------------------
-- The family (or a managing contact) starts paying. Amounts come from the booking, which came from
-- the stored quote; only the card's origin is chosen here, because the fee depends on it.
create or replace function public.prepare_checkout(p_booking_id uuid, p_international boolean)
returns table (
  reference text, amount_kobo bigint, fee_kobo bigint, transaction_charge_kobo bigint,
  subaccount_code text, payer_email text, split boolean
)
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.current_profile_id();
  bk public.bookings;
  sub text;
  fee_bps integer;
  fee bigint;
  total bigint;
  mode text := coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment');
  ref text;
begin
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null or me is null
     or not (bk.family_profile_id = me or private.contact_can_manage(bk.care_recipient_id)) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status <> 'awaiting_payment' then
    raise exception 'This booking is not waiting for payment' using errcode = 'P0001', hint = 'status';
  end if;
  if bk.start_at <= now() then
    raise exception 'The start time has passed. Ask a coordinator to rebook it' using errcode = 'P0001', hint = 'start';
  end if;
  select c.paystack_subaccount_code into sub from public.caregivers c where c.id = bk.caregiver_id;
  if mode = 'split_at_payment' and sub is null then
    raise exception 'This caregiver cannot be paid yet. A coordinator will contact you' using errcode = 'P0001', hint = 'subaccount';
  end if;

  fee_bps := coalesce((private.setting_json('family_fee_bps') ->> case when p_international then 'international' else 'local' end)::integer, 0);
  fee := private.apply_bps(bk.service_kobo, fee_bps);
  total := bk.service_kobo + bk.transport_kobo + fee + bk.assessment_fee_kobo - bk.assessment_credit_kobo;
  update public.bookings set fee_kobo = fee where id = bk.id;

  ref := 'LK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 18));
  insert into public.payments (booking_id, payer_profile_id, paystack_reference, amount_kobo, fee_kobo, international_fee)
  values (bk.id, me, ref, total, fee, coalesce(p_international, false));

  reference := ref;
  amount_kobo := total;
  fee_kobo := fee;
  -- What Loving Keepers keeps; the subaccount gets the rest, which is the caregiver's net amount.
  transaction_charge_kobo := total - bk.caregiver_net_kobo;
  subaccount_code := case when mode = 'split_at_payment' then sub end;
  payer_email := (select p.email from public.profiles p where p.id = me);
  split := mode = 'split_at_payment';
  return next;
end;
$$;

-- Before paying, a family can let this caregiver go and choose another from the same list.
create or replace function public.release_unpaid_booking(p_booking_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null
     or not (bk.family_profile_id = private.current_profile_id() or private.contact_can_manage(bk.care_recipient_id)) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status <> 'awaiting_payment' or exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid') then
    raise exception 'This booking is paid. Ask a coordinator to cancel it' using errcode = 'P0001', hint = 'status';
  end if;
  update public.bookings
  set status = 'cancelled', cancelled_at = now(), cancelled_by = private.current_profile_id(),
      cancellation_reason = 'Family chose another caregiver before paying'
  where id = bk.id;
  update public.shortlists set chosen = false where request_id = bk.request_id and caregiver_id = bk.caregiver_id;
  update public.booking_requests set status = 'shortlisted' where id = bk.request_id;
  return bk.request_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Money in: called by the webhook (service role) after the signature check and verify call
-- ---------------------------------------------------------------------------
create or replace function private.flag(p_kind text, p_reference text, p_payment uuid, p_booking uuid, p_details jsonb)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.reconciliation_flags (kind, paystack_reference, payment_id, booking_id, details)
  values (p_kind, p_reference, p_payment, p_booking, coalesce(p_details, '{}'))
  on conflict do nothing;
$$;

create or replace function public.record_paystack_charge(
  p_reference text, p_amount_kobo bigint, p_currency text, p_card_country text, p_channel text,
  p_paid_at timestamptz, p_raw jsonb
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  pay public.payments;
  bk public.bookings;
begin
  select * into pay from public.payments where paystack_reference = p_reference for update;
  if pay.id is null then
    perform private.flag('missing_payment', p_reference, null, null,
      jsonb_build_object('amount_kobo', p_amount_kobo, 'currency', p_currency));
    return 'unknown_reference';
  end if;
  if pay.status = 'paid' then
    return 'already_recorded';
  end if;
  if p_amount_kobo <> pay.amount_kobo or upper(coalesce(p_currency, '')) <> 'NGN' then
    perform private.flag('amount_mismatch', p_reference, pay.id, pay.booking_id,
      jsonb_build_object('expected_kobo', pay.amount_kobo, 'paid_kobo', p_amount_kobo, 'currency', p_currency));
    update public.payments set raw_event = p_raw where id = pay.id;
    return 'amount_mismatch';
  end if;

  update public.payments
  set status = 'paid', paid_at = coalesce(p_paid_at, now()), verified_at = now(),
      card_country = upper(nullif(p_card_country, '')), channel = p_channel, raw_event = p_raw
  where id = pay.id;

  -- A local fee paid with a card issued abroad (or the other way round): a coordinator decides.
  if p_channel = 'card' and p_card_country is not null and p_card_country <> ''
     and (upper(p_card_country) <> 'NG') <> pay.international_fee then
    perform private.flag('card_country', p_reference, pay.id, pay.booking_id,
      jsonb_build_object('card_country', p_card_country, 'international_fee_charged', pay.international_fee));
  end if;

  select * into bk from public.bookings where id = pay.booking_id for update;
  if bk.status <> 'awaiting_payment' then
    perform private.flag('extra_payment', p_reference, pay.id, bk.id, jsonb_build_object('booking_status', bk.status));
    return 'booking_not_awaiting_payment';
  end if;
  update public.bookings set status = 'confirmed', confirmed_at = now() where id = bk.id;
  update public.payments set confirms_booking = true where id = pay.id;
  insert into public.payouts (booking_id, caregiver_id, amount_kobo)
  values (bk.id, bk.caregiver_id, bk.caregiver_net_kobo)
  on conflict (booking_id) do nothing;
  return 'confirmed';
end;
$$;

create or replace function public.record_paystack_charge_failed(p_reference text, p_raw jsonb)
returns void
language sql security definer
set search_path = ''
as $$
  update public.payments set status = 'failed', raw_event = p_raw
  where paystack_reference = p_reference and status = 'initialized';
$$;

-- Refund webhooks: processed or failed.
create or replace function public.record_paystack_refund(p_paystack_refund_id text, p_transaction_reference text, p_status text, p_raw jsonb)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  rf public.refunds;
  pay public.payments;
  refunded bigint;
begin
  select r.* into rf from public.refunds r
  where r.paystack_refund_id = p_paystack_refund_id
     or (r.paystack_refund_id is null and r.status = 'pending'
         and r.payment_id = (select p.id from public.payments p where p.paystack_reference = p_transaction_reference))
  order by (r.paystack_refund_id = p_paystack_refund_id) desc nulls last, r.created_at
  limit 1
  for update;
  if rf.id is null then
    return 'unknown_refund';
  end if;
  if p_status = 'processed' then
    update public.refunds set status = 'processed', paystack_refund_id = coalesce(paystack_refund_id, p_paystack_refund_id) where id = rf.id;
    select * into pay from public.payments where id = rf.payment_id;
    select coalesce(sum(amount_kobo), 0) into refunded from public.refunds where payment_id = pay.id and status = 'processed';
    update public.payments
    set status = case when refunded >= pay.amount_kobo then 'refunded'::public.payment_status else 'partially_refunded'::public.payment_status end
    where id = pay.id;
  elsif p_status = 'failed' then
    update public.refunds set status = 'failed' where id = rf.id;
    perform private.flag('refund_failed', p_transaction_reference, rf.payment_id, null, coalesce(p_raw, '{}'));
  end if;
  return p_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- Refunds from the admin console, by the cancellation rules
-- ---------------------------------------------------------------------------
-- What cancelling a paid booking now would mean. p_who: 'family' (rules by hours before the start;
-- a no-show is the last rule), 'caregiver' (everything back, one strike) or 'other' (coordinator
-- sets the amount). The payment and protection fee is only refunded when the caregiver cancels.
create or replace function public.refund_quote(p_booking_id uuid, p_who text, p_no_show boolean default false)
returns table (
  paid_kobo bigint, already_refunded_kobo bigint, refund_kobo bigint, caregiver_share_kobo bigint,
  share_bps integer, hours_before numeric, rule text
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  pay public.payments;
  rules jsonb := private.setting_json('cancellation_rules');
  r jsonb;
begin
  perform private.require_staff();
  select * into bk from public.bookings where id = p_booking_id;
  if bk.id is null then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  select * into pay from public.payments where booking_id = bk.id and status in ('paid', 'partially_refunded')
  order by confirms_booking desc, paid_at limit 1;
  if pay.id is null then
    raise exception 'There is no payment to refund' using errcode = 'P0001', hint = 'payment';
  end if;
  paid_kobo := pay.amount_kobo;
  select coalesce(sum(x.amount_kobo), 0) into already_refunded_kobo from public.refunds x
  where x.payment_id = pay.id and x.status in ('pending', 'processed');
  hours_before := round(extract(epoch from bk.start_at - now()) / 3600.0, 1);

  if p_who = 'caregiver' then
    share_bps := 0;
    caregiver_share_kobo := 0;
    refund_kobo := pay.amount_kobo;
    rule := 'Caregiver cancelled or did not come: full refund, including the payment and protection fee';
  elsif p_who = 'family' then
    -- Rules are ordered from the most hours before to the least; the first one met applies.
    for r in select value from jsonb_array_elements(rules -> 'family') order by (value ->> 'min_hours_before')::numeric desc loop
      if not p_no_show and hours_before >= (r ->> 'min_hours_before')::numeric then
        share_bps := (r ->> 'caregiver_share_bps')::integer;
        exit;
      end if;
      share_bps := (r ->> 'caregiver_share_bps')::integer; -- falls through to the last rule
    end loop;
    caregiver_share_kobo := private.apply_bps(bk.service_kobo, share_bps);
    refund_kobo := bk.service_kobo - caregiver_share_kobo;
    rule := case when p_no_show then 'No-show' else 'Family cancelled ' || hours_before || ' hours before the start' end
      || ': ' || (share_bps / 100.0)::numeric(5, 1) || '% of the service price to the caregiver, the rest of the service price refunded';
  elsif p_who = 'other' then
    share_bps := null;
    caregiver_share_kobo := null;
    refund_kobo := pay.amount_kobo;
    rule := 'Coordinator decides the amount';
  else
    raise exception 'Choose who cancelled' using errcode = 'P0001', hint = 'who';
  end if;
  refund_kobo := least(refund_kobo, pay.amount_kobo - already_refunded_kobo);
  return next;
end;
$$;

create or replace function public.create_refund(
  p_booking_id uuid, p_who text, p_reason text, p_amount_kobo bigint default null, p_no_show boolean default false
)
returns table (refund_id uuid, paystack_reference text, amount_kobo bigint)
language plpgsql security definer
set search_path = ''
as $$
declare
  q record;
  bk public.bookings;
  pay public.payments;
  amount bigint;
  strikes_rule jsonb := private.setting_json('reliability');
  recent integer;
  new_id uuid;
begin
  perform private.require_staff();
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Write the reason' using errcode = 'P0001', hint = 'reason';
  end if;
  select * into q from public.refund_quote(p_booking_id, p_who, p_no_show);
  select * into bk from public.bookings where id = p_booking_id for update;
  select * into pay from public.payments where booking_id = bk.id and status in ('paid', 'partially_refunded')
  order by confirms_booking desc, paid_at limit 1;

  amount := case when p_who = 'other' then p_amount_kobo else q.refund_kobo end;
  if amount is null or amount <= 0 then
    raise exception 'Nothing to refund' using errcode = 'P0001', hint = 'amount';
  end if;
  if amount > q.paid_kobo - q.already_refunded_kobo then
    raise exception 'At most % kobo can be refunded', q.paid_kobo - q.already_refunded_kobo using errcode = 'P0001', hint = 'amount';
  end if;

  insert into public.refunds (payment_id, amount_kobo, reason, kind, created_by)
  values (pay.id, amount, left(trim(p_reason), 500), p_who, private.current_profile_id())
  returning id into new_id;

  if p_who in ('family', 'caregiver') and bk.status not in ('cancelled', 'completed') then
    update public.bookings
    set status = 'cancelled', cancelled_at = now(), cancelled_by = private.current_profile_id(),
        cancellation_reason = left(trim(p_reason), 500)
    where id = bk.id;
    -- The caregiver keeps the cancellation share (family) or nothing (caregiver cancelled).
    update public.payouts set amount_kobo = coalesce(q.caregiver_share_kobo, 0), held_kobo = least(held_kobo, coalesce(q.caregiver_share_kobo, 0))
    where booking_id = bk.id;
  end if;

  if p_who = 'caregiver' then
    insert into public.caregiver_strikes (caregiver_id, booking_id, reason, created_by)
    values (bk.caregiver_id, bk.id, left(trim(p_reason), 500), private.current_profile_id());
    select count(*) into recent from public.caregiver_strikes s
    where s.caregiver_id = bk.caregiver_id
      and s.created_at > now() - make_interval(days => coalesce((strikes_rule ->> 'window_days')::integer, 90));
    update public.caregivers set reliability_strikes = recent where id = bk.caregiver_id;
    if recent >= coalesce((strikes_rule ->> 'strikes_to_suspend')::integer, 3)
       and (select c.status from public.caregivers c where c.id = bk.caregiver_id) = 'approved' then
      perform public.move_caregiver_stage(bk.caregiver_id, 'suspended',
        recent || ' reliability strikes in ' || coalesce((strikes_rule ->> 'window_days')::integer, 90) || ' days. Review before they work again.');
    end if;
  end if;

  refund_id := new_id;
  paystack_reference := pay.paystack_reference;
  amount_kobo := amount;
  return next;
end;
$$;

-- After calling Paystack's refund API: its id, or the failure.
create or replace function public.set_refund_result(p_refund_id uuid, p_paystack_refund_id text, p_failed boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  if p_failed then
    update public.refunds set status = 'failed' where id = p_refund_id and status = 'pending';
  else
    update public.refunds set paystack_refund_id = p_paystack_refund_id where id = p_refund_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payouts: eligible 24 hours after the last check-out; an open issue holds only the disputed part
-- ---------------------------------------------------------------------------
create or replace function private.refresh_payout(p_booking_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  po public.payouts;
  bk public.bookings;
  delay numeric := coalesce(private.setting_num('payout_delay_hours'), 24);
  expected integer;
  done integer;
  last_out timestamptz;
  held bigint;
begin
  select * into po from public.payouts where booking_id = p_booking_id for update;
  if po.id is null or po.status in ('released', 'failed') then
    return;
  end if;
  select * into bk from public.bookings where id = p_booking_id;
  select coalesce(sum(i.disputed_kobo), 0) into held from public.issues i
  where i.booking_id = p_booking_id and i.status in ('open', 'investigating');
  held := least(held, po.amount_kobo);

  select count(*) into expected from private.request_slots(bk.request_id);
  select count(*) filter (where v.check_out_at is not null), max(v.check_out_at) into done, last_out
  from public.visits v where v.booking_id = p_booking_id;

  update public.payouts
  set held_kobo = held,
      eligible_at = case when bk.status <> 'cancelled' and expected > 0 and done >= expected
                         then last_out + make_interval(mins => (delay * 60)::integer) end,
      status = case
        when held > 0 then 'on_hold'::public.payout_status
        when bk.status = 'cancelled' and po.amount_kobo > 0 then 'eligible'::public.payout_status
        when bk.status <> 'cancelled' and expected > 0 and done >= expected
             and last_out + make_interval(mins => (delay * 60)::integer) <= now() then 'eligible'::public.payout_status
        else 'pending'::public.payout_status
      end
  where id = po.id;
end;
$$;

create or replace function private.issues_refresh_payout()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if coalesce(new.booking_id, old.booking_id) is not null then
    perform private.refresh_payout(coalesce(new.booking_id, old.booking_id));
  end if;
  return coalesce(new, old);
end;
$$;
create trigger issues_refresh_payout after insert or update or delete on public.issues
  for each row execute function private.issues_refresh_payout();

create or replace function private.visits_refresh_payout()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.refresh_payout(coalesce(new.booking_id, old.booking_id));
  return coalesce(new, old);
end;
$$;
create trigger visits_refresh_payout after insert or update of check_out_at or delete on public.visits
  for each row execute function private.visits_refresh_payout();

-- Daily job: moves payouts whose 24 hours have passed to eligible.
create or replace function public.refresh_due_payouts()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer := 0;
  b uuid;
begin
  for b in select p.booking_id from public.payouts p where p.status in ('pending', 'on_hold') loop
    perform private.refresh_payout(b);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily reconciliation (service role): Paystack's successful transactions for a day, compared with ours
-- ---------------------------------------------------------------------------
create or replace function public.reconcile_paystack_day(p_from timestamptz, p_to timestamptz, p_transactions jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  t jsonb;
  pay public.payments;
  n integer := 0;
begin
  -- p_transactions: [{reference, amount_kobo, currency}] of successful Paystack transactions.
  for t in select value from jsonb_array_elements(coalesce(p_transactions, '[]')) loop
    select * into pay from public.payments where paystack_reference = t ->> 'reference';
    if pay.id is null then
      perform private.flag('missing_payment', t ->> 'reference', null, null, t);
      n := n + 1;
    elsif pay.amount_kobo <> (t ->> 'amount_kobo')::bigint then
      perform private.flag('amount_mismatch', pay.paystack_reference, pay.id, pay.booking_id, t);
      n := n + 1;
    elsif pay.status = 'initialized' then
      -- Paystack has it, we never recorded it (a missed webhook).
      perform private.flag('missing_payment', pay.paystack_reference, pay.id, pay.booking_id, t);
      n := n + 1;
    end if;
  end loop;
  -- Ours marked paid in the window but not in Paystack's list.
  for pay in
    select * from public.payments p
    where p.status in ('paid', 'partially_refunded', 'refunded') and p.paid_at >= p_from and p.paid_at < p_to
      and not exists (select 1 from jsonb_array_elements(coalesce(p_transactions, '[]')) x where x ->> 'reference' = p.paystack_reference)
  loop
    perform private.flag('not_in_paystack', pay.paystack_reference, pay.id, pay.booking_id, '{}');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.prepare_checkout(uuid, boolean) from public, anon;
revoke execute on function public.release_unpaid_booking(uuid) from public, anon;
revoke execute on function public.refund_quote(uuid, text, boolean) from public, anon;
revoke execute on function public.create_refund(uuid, text, text, bigint, boolean) from public, anon;
revoke execute on function public.set_refund_result(uuid, text, boolean) from public, anon;
grant execute on function public.prepare_checkout(uuid, boolean) to authenticated;
grant execute on function public.release_unpaid_booking(uuid) to authenticated;
grant execute on function public.refund_quote(uuid, text, boolean) to authenticated;
grant execute on function public.create_refund(uuid, text, text, bigint, boolean) to authenticated;
grant execute on function public.set_refund_result(uuid, text, boolean) to authenticated;

-- Money in and the daily jobs: service role only (webhook and cron).
revoke execute on function public.record_paystack_charge(text, bigint, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke execute on function public.record_paystack_charge_failed(text, jsonb) from public, anon, authenticated;
revoke execute on function public.record_paystack_refund(text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.refresh_due_payouts() from public, anon, authenticated;
revoke execute on function public.reconcile_paystack_day(timestamptz, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.record_paystack_charge(text, bigint, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.record_paystack_charge_failed(text, jsonb) to service_role;
grant execute on function public.record_paystack_refund(text, text, text, jsonb) to service_role;
grant execute on function public.refresh_due_payouts() to service_role;
grant execute on function public.reconcile_paystack_day(timestamptz, timestamptz, jsonb) to service_role;
revoke execute on function private.flag(text, text, uuid, uuid, jsonb) from public, anon, authenticated;
