-- Custom placement fee, paid online (decided 31 December 2026):
-- the family pays the full fee once they have chosen a caregiver from the candidates shared, before the
-- caregiver starts. Fixed fees: live-out, live-in, special needs, plus an urgent supplement, per caregiver.
-- A free replacement within 60 days of the start date; no cash refund once someone is placed.

insert into public.settings (key, value, is_public, description) values
  ('placement_fees_kobo', '{"live_out": 15000000, "live_in": 20000000, "special_needs": 25000000, "urgent": 5000000}', true,
   'Custom placement fee per caregiver placed, by kind, plus the urgent supplement (start within 7 days).'),
  ('placement_guarantee_days', '60', true,
   'Days after the start date in which a custom placement is replaced free of charge.')
on conflict (key) do nothing;

alter table public.placement_enquiries
  add column fee_kind text check (fee_kind in ('live_out', 'live_in', 'special_needs')),
  add column fee_urgent boolean not null default false,
  add column fee_caregivers integer check (fee_caregivers between 1 and 50),
  add column payment_token text unique check (payment_token is null or char_length(payment_token) = 64),
  add column payment_requested_at timestamptz,
  add column paid_at timestamptz,
  add column guarantee_until date;

-- One row per checkout attempt. The webhook marks the paid one, after asking Paystack for the real amount.
create table public.placement_payments (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.placement_enquiries (id) on delete restrict,
  paystack_reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null default 'initialized' check (status in ('initialized', 'paid', 'failed')),
  terms_accepted_at timestamptz not null,
  paid_at timestamptz,
  channel text,
  raw_event jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index placement_payments_enquiry on public.placement_payments (enquiry_id, created_at);
create trigger placement_payments_set_updated_at before update on public.placement_payments
  for each row execute function private.set_updated_at();

alter table public.placement_payments enable row level security;
create policy "staff read placement payments" on public.placement_payments
  for select to authenticated using ((select private.is_staff()));
revoke all on public.placement_payments from anon, authenticated;
grant select on public.placement_payments to authenticated;

-- ---------------------------------------------------------------------------
-- The fee
-- ---------------------------------------------------------------------------
create or replace function private.placement_fee(p_kind text, p_urgent boolean, p_caregivers integer)
returns bigint
language sql stable security definer
set search_path = ''
as $$
  select ((f ->> p_kind)::bigint + case when p_urgent then coalesce((f ->> 'urgent')::bigint, 0) else 0 end) * greatest(p_caregivers, 1)
  from (select private.setting_json('placement_fees_kobo') as f) s
  where f ? p_kind;
$$;

-- ---------------------------------------------------------------------------
-- Staff ask the family to pay: once the family has chosen a caregiver from the candidates shared
-- ---------------------------------------------------------------------------
create or replace function public.request_placement_payment(
  p_enquiry_id uuid, p_fee_kind text, p_urgent boolean, p_caregivers integer, p_start_on date
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  e public.placement_enquiries;
  fee bigint;
  token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  days integer := coalesce(private.setting_num('placement_guarantee_days'), 60)::integer;
begin
  perform private.require_staff();
  select * into e from public.placement_enquiries where id = p_enquiry_id for update;
  if e.id is null then
    raise exception 'Enquiry not found' using errcode = 'P0002';
  end if;
  if e.paid_at is not null then
    raise exception 'The placement fee is already paid' using errcode = 'P0001', hint = 'paid';
  end if;
  if e.status <> 'candidates_shared' then
    raise exception 'Ask for payment once the family has chosen a caregiver from the candidates shared' using errcode = 'P0001', hint = 'status';
  end if;
  if e.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Add the family''s email address first' using errcode = 'P0001', hint = 'email';
  end if;
  if p_start_on is null or p_start_on < (now() at time zone 'Africa/Lagos')::date then
    raise exception 'Choose the caregiver''s start date' using errcode = 'P0001', hint = 'start_on';
  end if;
  if p_caregivers is null or p_caregivers < 1 or p_caregivers > 50 then
    raise exception 'Between 1 and 50 caregivers' using errcode = 'P0001', hint = 'caregivers';
  end if;
  fee := private.placement_fee(p_fee_kind, coalesce(p_urgent, false), p_caregivers);
  if fee is null or fee <= 0 then
    raise exception 'Choose the kind of placement' using errcode = 'P0001', hint = 'fee_kind';
  end if;

  update public.placement_enquiries
  set fee_kind = p_fee_kind, fee_urgent = coalesce(p_urgent, false), fee_caregivers = p_caregivers, fee_kobo = fee,
      start_on = p_start_on, payment_token = token, payment_requested_at = now()
  where id = e.id;

  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  values (
    null, 'email', 'placement_payment_requested',
    jsonb_build_object(
      'to_first', split_part(trim(e.full_name), ' ', 1), 'token', token, 'fee_kobo', fee, 'fee_kind', p_fee_kind,
      'urgent', coalesce(p_urgent, false), 'caregivers', p_caregivers, 'start_date', p_start_on, 'guarantee_days', days),
    e.email, 'placement_payment_requested:' || e.id || ':' || token);
  return token;
end;
$$;

-- ---------------------------------------------------------------------------
-- The payment page (server, service role): what the family sees, by the link's token
-- ---------------------------------------------------------------------------
create or replace function public.placement_payment_view(p_token text)
returns table (
  enquiry_id uuid, full_name text, email text, assignment_location text, caregiver_type text, fee_kind text, fee_urgent boolean,
  fee_caregivers integer, fee_kobo bigint, start_on date, paid_at timestamptz, guarantee_until date, guarantee_days integer, payable boolean
)
language sql stable security definer
set search_path = ''
as $$
  select e.id, e.full_name, e.email, e.assignment_location, e.caregiver_type, e.fee_kind, e.fee_urgent, e.fee_caregivers, e.fee_kobo,
         e.start_on, e.paid_at, e.guarantee_until, coalesce(private.setting_num('placement_guarantee_days'), 60)::integer,
         e.paid_at is null and e.status = 'candidates_shared' and e.fee_kobo is not null
  from public.placement_enquiries e
  where p_token is not null and char_length(p_token) = 64 and e.payment_token = p_token;
$$;

-- Starts a checkout: the amount always comes from the enquiry, never from the browser.
create or replace function public.prepare_placement_checkout(p_token text)
returns table (reference text, amount_kobo bigint, payer_email text, enquiry_id uuid)
language plpgsql security definer
set search_path = ''
as $$
declare
  e public.placement_enquiries;
  ref text := 'LKP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  select * into e from public.placement_enquiries where p_token is not null and payment_token = p_token for update;
  if e.id is null then
    raise exception 'This payment link is not valid. Ask the coordinator for a new one' using errcode = 'P0002';
  end if;
  if e.paid_at is not null then
    raise exception 'The placement fee is already paid. Thank you' using errcode = 'P0001', hint = 'paid';
  end if;
  if e.status <> 'candidates_shared' or e.fee_kobo is null then
    raise exception 'This payment link is no longer open. Ask the coordinator' using errcode = 'P0001', hint = 'status';
  end if;
  insert into public.placement_payments (enquiry_id, paystack_reference, amount_kobo, terms_accepted_at)
  values (e.id, ref, e.fee_kobo, now());
  return query select ref, e.fee_kobo, e.email, e.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Money in (webhook, service role): the verified charge marks the enquiry placed
-- ---------------------------------------------------------------------------
create or replace function public.record_placement_charge(
  p_reference text, p_amount_kobo bigint, p_currency text, p_channel text, p_paid_at timestamptz, p_raw jsonb
)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  pay public.placement_payments;
  e public.placement_enquiries;
  days integer := coalesce(private.setting_num('placement_guarantee_days'), 60)::integer;
begin
  select * into pay from public.placement_payments where paystack_reference = p_reference for update;
  if pay.id is null then
    perform private.flag('missing_payment', p_reference, null, null, jsonb_build_object('amount_kobo', p_amount_kobo, 'currency', p_currency, 'placement', true));
    return 'unknown_reference';
  end if;
  if pay.status = 'paid' then
    return 'already_recorded';
  end if;
  if p_amount_kobo <> pay.amount_kobo or upper(coalesce(p_currency, '')) <> 'NGN' then
    perform private.flag('amount_mismatch', p_reference, null, null,
      jsonb_build_object('expected_kobo', pay.amount_kobo, 'paid_kobo', p_amount_kobo, 'currency', p_currency, 'placement_enquiry_id', pay.enquiry_id));
    update public.placement_payments set raw_event = p_raw where id = pay.id;
    return 'amount_mismatch';
  end if;

  update public.placement_payments
  set status = 'paid', paid_at = coalesce(p_paid_at, now()), channel = p_channel, raw_event = p_raw
  where id = pay.id;

  select * into e from public.placement_enquiries where id = pay.enquiry_id for update;
  if e.paid_at is not null then
    perform private.flag('extra_payment', p_reference, null, null, jsonb_build_object('placement_enquiry_id', e.id));
    return 'already_paid';
  end if;

  perform set_config('app.placement_note', 'Placement fee paid online', true);
  update public.placement_enquiries
  set paid_at = coalesce(p_paid_at, now()),
      guarantee_until = coalesce(start_on, (now() at time zone 'Africa/Lagos')::date) + days,
      status = case when status in ('candidates_shared', 'quote_sent', 'sourcing', 'under_review', 'info_needed', 'new') then 'placed'::public.placement_status else status end
  where id = e.id
  returning * into e;
  perform set_config('app.placement_note', '', true);

  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  values (null, 'email', 'placement_paid',
    jsonb_build_object('to_first', split_part(trim(e.full_name), ' ', 1), 'fee_kobo', pay.amount_kobo, 'reference', p_reference,
      'start_date', e.start_on, 'guarantee_until', e.guarantee_until, 'guarantee_days', days),
    e.email, 'placement_paid:' || pay.id);
  perform private.enqueue_staff('placement_paid_staff',
    jsonb_build_object('enquiry_id', e.id, 'family_name', e.full_name, 'fee_kobo', pay.amount_kobo, 'start_date', e.start_on),
    'placement_paid_staff:' || pay.id);
  return 'placed';
end;
$$;

create or replace function public.record_placement_charge_failed(p_reference text, p_raw jsonb)
returns void
language sql security definer
set search_path = ''
as $$
  update public.placement_payments set status = 'failed', raw_event = p_raw
  where paystack_reference = p_reference and status = 'initialized';
$$;

-- ---------------------------------------------------------------------------
-- Daily reconciliation now knows placement payments too
-- ---------------------------------------------------------------------------
create or replace function public.reconcile_paystack_day(p_from timestamptz, p_to timestamptz, p_transactions jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  t jsonb;
  pay public.payments;
  pp public.placement_payments;
  n integer := 0;
begin
  -- p_transactions: [{reference, amount_kobo, currency}] of successful Paystack transactions.
  for t in select value from jsonb_array_elements(coalesce(p_transactions, '[]')) loop
    select * into pay from public.payments where paystack_reference = t ->> 'reference';
    if pay.id is null then
      select * into pp from public.placement_payments where paystack_reference = t ->> 'reference';
      if pp.id is null then
        perform private.flag('missing_payment', t ->> 'reference', null, null, t);
        n := n + 1;
      elsif pp.amount_kobo <> (t ->> 'amount_kobo')::bigint then
        perform private.flag('amount_mismatch', pp.paystack_reference, null, null, t || jsonb_build_object('placement_enquiry_id', pp.enquiry_id));
        n := n + 1;
      elsif pp.status = 'initialized' then
        perform private.flag('missing_payment', pp.paystack_reference, null, null, t || jsonb_build_object('placement_enquiry_id', pp.enquiry_id));
        n := n + 1;
      end if;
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
  for pp in
    select * from public.placement_payments p
    where p.status = 'paid' and p.paid_at >= p_from and p.paid_at < p_to
      and not exists (select 1 from jsonb_array_elements(coalesce(p_transactions, '[]')) x where x ->> 'reference' = p.paystack_reference)
  loop
    perform private.flag('not_in_paystack', pp.paystack_reference, null, null, jsonb_build_object('placement_enquiry_id', pp.enquiry_id));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function private.placement_fee(text, boolean, integer) from public, anon, authenticated;
revoke execute on function public.request_placement_payment(uuid, text, boolean, integer, date) from public, anon;
grant execute on function public.request_placement_payment(uuid, text, boolean, integer, date) to authenticated;
-- The payment page and money in: server code with the service role only.
revoke execute on function public.placement_payment_view(text) from public, anon, authenticated;
revoke execute on function public.prepare_placement_checkout(text) from public, anon, authenticated;
revoke execute on function public.record_placement_charge(text, bigint, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke execute on function public.record_placement_charge_failed(text, jsonb) from public, anon, authenticated;
grant execute on function public.placement_payment_view(text) to service_role;
grant execute on function public.prepare_placement_checkout(text) to service_role;
grant execute on function public.record_placement_charge(text, bigint, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.record_placement_charge_failed(text, jsonb) to service_role;
