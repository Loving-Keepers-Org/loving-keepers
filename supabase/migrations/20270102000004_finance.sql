-- Finance: the books for Loving Keepers, for admins only.
--
-- Payments run in 'hold_and_release' mode: families pay Loving Keepers in full through Paystack and
-- caregivers are paid by Paystack transfer from the same balance. So every naira of the business
-- passes through records we already keep, and the ledger is built from them as it is read (never
-- copied, so it can't drift):
--   money in:  booking payments, placement fees (Paystack), and manual income or capital
--   money out: Paystack fees on those payments, refunds, caregiver transfers, and manual expenses
--
-- What people type in is public.finance_entries: business expenses (with a receipt), other income,
-- and owner capital in or out (not income or expense, but it moves cash). Entries are never deleted;
-- a mistake is voided with a reason.
--
-- A finished month can be closed: its figures are saved as they stood, and entries dated in it
-- can no longer be added, changed or voided until an admin reopens it (audited).
--
-- Figures are on a cash basis (when money moved), in Lagos time. Tax treatment is for the
-- accountant; the CSV export feeds their software.

begin;

-- ---------------------------------------------------------------------------
-- Manual entries
-- ---------------------------------------------------------------------------
create table public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('expense', 'income', 'capital_in', 'capital_out')),
  category text not null,
  occurred_on date not null,
  description text not null check (length(trim(description)) between 2 and 300),
  counterparty text not null default '' check (length(counterparty) <= 120),
  amount_kobo bigint not null check (amount_kobo > 0 and amount_kobo <= 100000000000),
  paid_via text not null default 'bank' check (paid_via in ('bank', 'cash', 'card', 'paystack', 'other')),
  reference text not null default '' check (length(reference) <= 120),
  receipt_path text check (receipt_path is null or receipt_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$'),
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  void_reason text check (void_reason is null or length(trim(void_reason)) between 5 and 300),
  created_by uuid references public.profiles (id) default private.current_profile_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((voided_at is null) = (void_reason is null)),
  check (
    case kind
      when 'expense' then category in ('salaries', 'contractors', 'rent', 'marketing', 'software', 'transport', 'training', 'insurance',
                                      'bank_charges', 'transfer_fees', 'taxes', 'professional', 'equipment', 'utilities', 'checks', 'other_expense')
      when 'income' then category in ('interest', 'grant', 'other_income')
      when 'capital_in' then category in ('owner_investment', 'loan_received')
      when 'capital_out' then category in ('owner_drawings', 'loan_repayment')
    end
  )
);
comment on table public.finance_entries is 'Money typed in by admins: expenses, other income, owner capital. Voided, never deleted.';
create index finance_entries_day on public.finance_entries (occurred_on desc);

create trigger set_updated_at before update on public.finance_entries for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.finance_entries for each row execute function private.audit_row();

alter table public.finance_entries enable row level security;
create policy "admins read finance entries" on public.finance_entries for select to authenticated using ((select private.is_admin()));
create policy "admins add finance entries" on public.finance_entries for insert to authenticated
  with check ((select private.is_admin()) and voided_at is null and created_by = (select private.current_profile_id()));
revoke all on public.finance_entries from anon, authenticated;
grant select, insert on public.finance_entries to authenticated;
-- Changes and voids go through the functions below.

-- ---------------------------------------------------------------------------
-- Closed months
-- ---------------------------------------------------------------------------
create table public.finance_months (
  id uuid primary key default gen_random_uuid(),
  month date not null unique check (extract(day from month) = 1),
  closed_at timestamptz not null default now(),
  closed_by uuid references public.profiles (id) default private.current_profile_id(),
  note text not null default '' check (length(note) <= 500),
  summary jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.finance_months is 'Months whose books are closed, with their figures as they stood at closing.';
create trigger set_updated_at before update on public.finance_months for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.finance_months for each row execute function private.audit_row();
alter table public.finance_months enable row level security;
create policy "admins read closed months" on public.finance_months for select to authenticated using ((select private.is_admin()));
revoke all on public.finance_months from anon, authenticated;
grant select on public.finance_months to authenticated;

create or replace function private.month_closed(p_day date)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.finance_months m where m.month = date_trunc('month', p_day)::date);
$$;

-- Nothing dated in a closed month can be added or changed.
create or replace function private.guard_finance_entries()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and private.month_closed(old.occurred_on) then
    raise exception 'That month is closed. Reopen it first' using errcode = 'P0001', hint = 'closed';
  end if;
  if private.month_closed(new.occurred_on) then
    raise exception 'That month is closed. Date it in an open month, or reopen the month' using errcode = 'P0001', hint = 'closed';
  end if;
  if new.occurred_on > (now() at time zone 'Africa/Lagos')::date + 31 then
    raise exception 'The date is too far ahead' using errcode = 'P0001', hint = 'date';
  end if;
  return new;
end;
$$;
create trigger guard_finance_entries before insert or update on public.finance_entries for each row execute function private.guard_finance_entries();

-- ---------------------------------------------------------------------------
-- Receipts: private files, admins only
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-receipts', 'finance-receipts', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "admins add receipts" on storage.objects for insert to authenticated
  with check (bucket_id = 'finance-receipts' and (select private.is_admin()));
create policy "admins read receipts" on storage.objects for select to authenticated
  using (bucket_id = 'finance-receipts' and (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Changing and voiding entries
-- ---------------------------------------------------------------------------
create or replace function public.update_finance_entry(
  p_id uuid, p_occurred_on date, p_category text, p_description text, p_counterparty text,
  p_amount_kobo bigint, p_paid_via text, p_reference text, p_receipt_path text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.finance_entries
  set occurred_on = p_occurred_on, category = p_category, description = trim(p_description), counterparty = trim(coalesce(p_counterparty, '')),
      amount_kobo = p_amount_kobo, paid_via = p_paid_via, reference = trim(coalesce(p_reference, '')),
      receipt_path = coalesce(p_receipt_path, receipt_path)
  where id = p_id and voided_at is null;
  if not found then
    raise exception 'Entry not found, or already voided' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.void_finance_entry(p_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Write why it is being voided' using errcode = 'P0001', hint = 'reason';
  end if;
  update public.finance_entries
  set voided_at = now(), voided_by = private.current_profile_id(), void_reason = left(trim(p_reason), 300)
  where id = p_id and voided_at is null;
  if not found then
    raise exception 'Entry not found, or already voided' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The ledger: every movement of money, built from the records as it is read
-- ---------------------------------------------------------------------------
create or replace function private.paystack_fee(p_raw jsonb)
returns bigint
language sql immutable
set search_path = ''
as $$
  select case when p_raw ->> 'fees' ~ '^\d{1,12}$' then (p_raw ->> 'fees')::bigint else 0 end;
$$;

create or replace function public.finance_ledger(p_from date, p_to date)
returns table (
  occurred_at timestamptz, category text, description text, reference text,
  money_in bigint, money_out bigint, source text, source_id uuid, booking_id uuid
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  tz constant text := 'Africa/Lagos';
  fa timestamptz := p_from::timestamp at time zone tz;
  ta timestamptz := (p_to + 1)::timestamp at time zone tz;
begin
  perform private.require_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then
    raise exception 'Choose dates up to ten years apart' using errcode = 'P0001', hint = 'dates';
  end if;
  return query
  with pays as (
    select p.id, p.paid_at, p.amount_kobo, p.paystack_reference, p.raw_event, p.booking_id,
           coalesce(s.name, 'Care') as service, coalesce(r.name, 'a client') as recipient
    from public.payments p
    join public.bookings b on b.id = p.booking_id
    left join public.booking_requests q on q.id = b.request_id
    left join public.services s on s.code = q.service_code
    left join public.care_recipients r on r.id = b.care_recipient_id
    where p.status in ('paid', 'refunded', 'partially_refunded') and p.paid_at >= fa and p.paid_at < ta
  ),
  placements as (
    select pp.id, pp.paid_at, pp.amount_kobo, pp.paystack_reference, pp.raw_event, e.full_name
    from public.placement_payments pp
    left join public.placement_enquiries e on e.id = pp.enquiry_id
    where pp.status = 'paid' and pp.paid_at >= fa and pp.paid_at < ta
  )
  select x.* from (
    select p.paid_at, 'family_payment'::text, 'Payment: ' || p.service || ' for ' || p.recipient, p.paystack_reference,
           p.amount_kobo, 0::bigint, 'payment'::text, p.id, p.booking_id
    from pays p
    union all
    select p.paid_at, 'paystack_fee', 'Paystack fee on ' || p.paystack_reference, p.paystack_reference,
           0::bigint, private.paystack_fee(p.raw_event), 'payment', p.id, p.booking_id
    from pays p where private.paystack_fee(p.raw_event) > 0
    union all
    select p.paid_at, 'placement_fee', 'Placement fee: ' || coalesce(p.full_name, 'enquiry'), p.paystack_reference,
           p.amount_kobo, 0::bigint, 'placement_payment', p.id, null::uuid
    from placements p
    union all
    select p.paid_at, 'paystack_fee', 'Paystack fee on ' || p.paystack_reference, p.paystack_reference,
           0::bigint, private.paystack_fee(p.raw_event), 'placement_payment', p.id, null::uuid
    from placements p where private.paystack_fee(p.raw_event) > 0
    union all
    select f.updated_at, 'refund', 'Refund: ' || left(f.reason, 120), coalesce(f.paystack_refund_id, pay.paystack_reference),
           0::bigint, f.amount_kobo, 'refund', f.id, pay.booking_id
    from public.refunds f join public.payments pay on pay.id = f.payment_id
    where f.status = 'processed' and f.updated_at >= fa and f.updated_at < ta
    union all
    select t.updated_at, 'caregiver_payout', 'Payout to ' || coalesce(pr.full_name, 'caregiver'), t.reference,
           0::bigint, t.amount_kobo, 'payout_transfer', t.id, po.booking_id
    from public.payout_transfers t
    join public.payouts po on po.id = t.payout_id
    left join public.caregivers c on c.id = po.caregiver_id
    left join public.profiles pr on pr.id = c.profile_id
    where t.status = 'paid' and t.updated_at >= fa and t.updated_at < ta
    union all
    select (e.occurred_on::timestamp + interval '12 hours') at time zone tz, e.category,
           e.description || case when e.counterparty <> '' then ' (' || e.counterparty || ')' else '' end, e.reference,
           case when e.kind in ('income', 'capital_in') then e.amount_kobo else 0 end,
           case when e.kind in ('expense', 'capital_out') then e.amount_kobo else 0 end,
           'entry', e.id, null::uuid
    from public.finance_entries e
    where e.voided_at is null and e.occurred_on between p_from and p_to
  ) x
  order by 1 desc, 7, 8;
end;
$$;

-- ---------------------------------------------------------------------------
-- Summary: the statement for a range, what's owed now, and breakdowns
-- ---------------------------------------------------------------------------
create or replace function public.finance_summary(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  tz constant text := 'Africa/Lagos';
  fa timestamptz := p_from::timestamp at time zone tz;
  ta timestamptz := (p_to + 1)::timestamp at time zone tz;
  out jsonb;
begin
  perform private.require_admin();
  with l as (select * from public.finance_ledger(p_from, p_to)),
  cat as (select category, sum(money_in) as money_in, sum(money_out) as money_out, count(*) as n from l group by category),
  paid as (
    select p.amount_kobo, case when p.confirms_booking then p.amount_kobo - b.caregiver_net_kobo else p.amount_kobo end as ours,
           coalesce(s.name, 'Other') as service, coalesce(a.city, 'Other') as city
    from public.payments p
    join public.bookings b on b.id = p.booking_id
    left join public.booking_requests q on q.id = b.request_id
    left join public.services s on s.code = q.service_code
    left join public.service_areas a on a.id = q.area_id
    where p.status in ('paid', 'refunded', 'partially_refunded') and p.paid_at >= fa and p.paid_at < ta
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'categories', coalesce((select jsonb_object_agg(category, jsonb_build_object('in', money_in, 'out', money_out, 'n', n)) from cat), '{}'),
    'our_share', coalesce((select sum(ours) from paid), 0),
    'by_service', coalesce((select jsonb_agg(jsonb_build_object('name', service, 'n', n, 'paid', t, 'ours', o) order by t desc)
                            from (select service, count(*) n, sum(amount_kobo) t, sum(ours) o from paid group by service) x), '[]'),
    'by_city', coalesce((select jsonb_agg(jsonb_build_object('name', city, 'n', n, 'paid', t, 'ours', o) order by t desc)
                         from (select city, count(*) n, sum(amount_kobo) t, sum(ours) o from paid group by city) x), '[]'),
    -- Right now, whatever the range: money that isn't ours yet.
    'owed_to_caregivers', (select coalesce(sum(greatest(po.amount_kobo - po.released_kobo, 0)), 0) from public.payouts po
                           where po.status in ('pending', 'eligible', 'on_hold', 'failed')),
    'held_for_care', (select coalesce(sum(p.amount_kobo - coalesce((select sum(f.amount_kobo) from public.refunds f where f.payment_id = p.id and f.status = 'processed'), 0)), 0)
                      from public.payments p join public.bookings b on b.id = p.booking_id
                      where p.status in ('paid', 'partially_refunded') and b.status in ('confirmed', 'in_progress', 'review_window', 'issue_raised'))
  ) into out;
  return out;
end;
$$;

-- Twelve months of money in and out (capital left out), for the chart and the month table.
create or replace function public.finance_months_series(p_last_month date)
returns table (month date, money_in bigint, money_out bigint, closed boolean)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  first_month date := (date_trunc('month', p_last_month) - interval '11 months')::date;
  last_day date := (date_trunc('month', p_last_month) + interval '1 month - 1 day')::date;
begin
  perform private.require_admin();
  return query
  with l as (
    select date_trunc('month', x.occurred_at at time zone 'Africa/Lagos')::date as m, x.money_in, x.money_out
    from public.finance_ledger(first_month, last_day) x
    where x.category not in ('owner_investment', 'loan_received', 'owner_drawings', 'loan_repayment')
  )
  select g::date, coalesce(sum(l.money_in), 0)::bigint, coalesce(sum(l.money_out), 0)::bigint,
         exists (select 1 from public.finance_months fm where fm.month = g::date)
  from generate_series(first_month, date_trunc('month', p_last_month)::date, interval '1 month') g
  left join l on l.m = g::date
  group by g order by g;
end;
$$;

-- What each caregiver was paid in a range (transfers that went through).
create or replace function public.finance_caregiver_totals(p_from date, p_to date)
returns table (caregiver_id uuid, full_name text, transfers bigint, paid_kobo bigint, bookings bigint, last_paid_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  tz constant text := 'Africa/Lagos';
begin
  perform private.require_admin();
  return query
  select c.id, coalesce(pr.full_name, 'Caregiver'), count(*), sum(t.amount_kobo)::bigint, count(distinct po.booking_id), max(t.updated_at)
  from public.payout_transfers t
  join public.payouts po on po.id = t.payout_id
  join public.caregivers c on c.id = po.caregiver_id
  left join public.profiles pr on pr.id = c.profile_id
  where t.status = 'paid' and t.updated_at >= p_from::timestamp at time zone tz and t.updated_at < (p_to + 1)::timestamp at time zone tz
  group by c.id, pr.full_name
  order by 4 desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Closing and reopening a month
-- ---------------------------------------------------------------------------
create or replace function public.close_finance_month(p_month date, p_note text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  m date := date_trunc('month', p_month)::date;
  last_day date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
begin
  perform private.require_admin();
  if last_day >= (now() at time zone 'Africa/Lagos')::date then
    raise exception 'Only a finished month can be closed' using errcode = 'P0001', hint = 'month';
  end if;
  if private.month_closed(m) then
    raise exception 'That month is already closed' using errcode = 'P0001', hint = 'closed';
  end if;
  insert into public.finance_months (month, note, summary)
  values (m, left(trim(coalesce(p_note, '')), 500), public.finance_summary(m, last_day));
end;
$$;

create or replace function public.reopen_finance_month(p_month date, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Write why it is being reopened' using errcode = 'P0001', hint = 'reason';
  end if;
  -- The audit log keeps the deleted row, with its figures; the reason goes in alongside it.
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  select private.current_profile_id(), 'reopen', 'finance_months', fm.id, to_jsonb(fm), jsonb_build_object('reason', left(trim(p_reason), 300))
  from public.finance_months fm where fm.month = date_trunc('month', p_month)::date;
  delete from public.finance_months where month = date_trunc('month', p_month)::date;
  if not found then
    raise exception 'That month is not closed' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_finance_entry(uuid, date, text, text, text, bigint, text, text, text) from public, anon;
revoke all on function public.void_finance_entry(uuid, text) from public, anon;
revoke all on function public.finance_ledger(date, date) from public, anon;
revoke all on function public.finance_summary(date, date) from public, anon;
revoke all on function public.finance_months_series(date) from public, anon;
revoke all on function public.finance_caregiver_totals(date, date) from public, anon;
revoke all on function public.close_finance_month(date, text) from public, anon;
revoke all on function public.reopen_finance_month(date, text) from public, anon;
grant execute on function public.update_finance_entry(uuid, date, text, text, text, bigint, text, text, text) to authenticated;
grant execute on function public.void_finance_entry(uuid, text) to authenticated;
grant execute on function public.finance_ledger(date, date) to authenticated;
grant execute on function public.finance_summary(date, date) to authenticated;
grant execute on function public.finance_months_series(date) to authenticated;
grant execute on function public.finance_caregiver_totals(date, date) to authenticated;
grant execute on function public.close_finance_month(date, text) to authenticated;
grant execute on function public.reopen_finance_month(date, text) to authenticated;

commit;
