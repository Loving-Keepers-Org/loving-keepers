-- Caregivers are paid from the Loving Keepers Paystack balance (decided 31 December 2026).
--
-- The family pays Loving Keepers in full (payment_mode 'hold_and_release': no split at payment).
-- Once a payout is due (payout_delay_hours after the last check-out, or when the booking completes,
-- and never the part an open issue holds), the app sends a Paystack transfer to the caregiver's
-- transfer recipient, and the transfer webhook records the result. A failed transfer stops that
-- payout and alerts admins, who can send it again.
--
-- Flow, per run of the 5-minute job (service role):
--   1. public.claim_payout_transfers(): queues a transfer row for every payout now due and returns them.
--   2. The app calls Paystack POST /transfer with each row's reference.
--   3. public.record_payout_transfer(): marks the row sent, paid or failed (from the API answer or
--      the transfer.success / transfer.failed / transfer.reversed webhook). Paid adds to released_kobo.

-- ---------------------------------------------------------------------------
-- Where a caregiver is paid: a Paystack transfer recipient, set by server code only
-- ---------------------------------------------------------------------------
-- (The paystack_recipient_code column is added in 20261231000022, which matching needs.)

-- (guard_caregivers protects it from the browser: also in 20261231000022.)

-- ---------------------------------------------------------------------------
-- Transfers
-- ---------------------------------------------------------------------------
create table public.payout_transfers (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references public.payouts (id),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  recipient_code text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'paid', 'failed')),
  paystack_transfer_code text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payout_transfers (payout_id);
create index on public.payout_transfers (status, created_at);
-- At most one transfer in flight per payout.
create unique index payout_transfers_one_open on public.payout_transfers (payout_id) where status in ('queued', 'sent');
alter table public.payout_transfers enable row level security;
create policy "admins read payout transfers" on public.payout_transfers for select to authenticated using (private.is_staff());
create trigger set_updated_at before update on public.payout_transfers for each row execute function private.set_updated_at();
create trigger audit_row after insert or update or delete on public.payout_transfers for each row execute function private.audit_row();

-- What is due now on a payout: everything not held and not already paid.
create or replace function private.payout_due_kobo(po public.payouts)
returns bigint
language sql stable
set search_path = ''
as $$
  select greatest(po.amount_kobo - po.held_kobo - po.released_kobo, 0);
$$;

-- Step 1 (service role): queue a transfer for every payout that is due, and return the queue
-- (including rows queued earlier that the app has not sent yet, so a crash is retried).
create or replace function public.claim_payout_transfers(p_max integer default 50)
returns table (transfer_id uuid, reference text, amount_kobo bigint, recipient_code text, caregiver_name text)
language plpgsql security definer
set search_path = ''
as $$
declare
  po public.payouts;
  bk public.bookings;
  cg public.caregivers;
begin
  if coalesce(private.setting_json('payment_mode') #>> '{}', 'split_at_payment') <> 'hold_and_release' then
    return;
  end if;
  perform public.refresh_due_payouts();

  for po in
    select p.* from public.payouts p
    where p.status in ('eligible', 'on_hold')
      and not exists (select 1 from public.payout_transfers t where t.payout_id = p.id and t.status in ('queued', 'sent'))
    order by p.eligible_at nulls last
    limit greatest(p_max, 1)
    for update skip locked
  loop
    select * into bk from public.bookings where id = po.booking_id;
    continue when not (bk.status = 'cancelled' or (po.eligible_at is not null and po.eligible_at <= now()));
    continue when private.payout_due_kobo(po) <= 0;
    select * into cg from public.caregivers where id = po.caregiver_id;
    continue when cg.paystack_recipient_code is null;
    insert into public.payout_transfers (payout_id, reference, amount_kobo, recipient_code)
    values (po.id, 'LKT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 18)),
            private.payout_due_kobo(po), cg.paystack_recipient_code);
  end loop;

  return query
    select t.id, t.reference, t.amount_kobo, t.recipient_code, p.full_name
    from public.payout_transfers t
    join public.payouts po2 on po2.id = t.payout_id
    join public.caregivers c on c.id = po2.caregiver_id
    join public.profiles p on p.id = c.profile_id
    where t.status = 'queued'
    order by t.created_at
    limit greatest(p_max, 1);
end;
$$;

-- Step 3 (service role): the result of a transfer, from the API answer or the webhook. Safe to call
-- more than once with the same result; a paid transfer is never undone except by 'reversed'.
create or replace function public.record_payout_transfer(p_reference text, p_status text, p_transfer_code text default null, p_reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  t public.payout_transfers;
  po public.payouts;
  new_status text := case lower(coalesce(p_status, ''))
    when 'success' then 'paid'
    when 'pending' then 'sent' when 'received' then 'sent' when 'otp' then 'sent' when 'processing' then 'sent'
    when 'failed' then 'failed' when 'reversed' then 'failed' when 'abandoned' then 'failed' when 'blocked' then 'failed'
    when 'rejected' then 'failed'
    else null end;
begin
  select * into t from public.payout_transfers where reference = p_reference for update;
  if t.id is null or new_status is null then
    return;
  end if;
  select * into po from public.payouts where id = t.payout_id for update;

  if new_status = 'paid' and t.status <> 'paid' then
    update public.payout_transfers set status = 'paid', paystack_transfer_code = coalesce(p_transfer_code, paystack_transfer_code), failure_reason = null
    where id = t.id;
    update public.payouts
    set released_kobo = released_kobo + t.amount_kobo,
        paystack_transfer_code = coalesce(p_transfer_code, paystack_transfer_code),
        status = case when held_kobo = 0 and released_kobo + t.amount_kobo >= amount_kobo then 'released'::public.payout_status else status end,
        released_at = case when held_kobo = 0 and released_kobo + t.amount_kobo >= amount_kobo then now() else released_at end
    where id = po.id;
    -- notify_payouts tells the caregiver when released_kobo goes up.
  elsif new_status = 'failed' and (t.status <> 'failed' or lower(p_status) = 'reversed') then
    update public.payout_transfers set status = 'failed', failure_reason = left(coalesce(p_reason, p_status), 500),
           paystack_transfer_code = coalesce(p_transfer_code, paystack_transfer_code)
    where id = t.id;
    -- A reversal of a transfer already counted as paid takes the money back off the payout.
    if t.status = 'paid' then
      update public.payouts set released_kobo = greatest(released_kobo - t.amount_kobo, 0), released_at = null where id = po.id;
    end if;
    update public.payouts set status = 'failed', hold_reason = 'Transfer failed: ' || left(coalesce(p_reason, p_status), 200) where id = po.id;
    perform private.enqueue_staff('payout_failed_staff',
      jsonb_build_object('booking_id', po.booking_id, 'amount_kobo', t.amount_kobo, 'reason', coalesce(p_reason, p_status)),
      'payout_failed:' || t.id);
  elsif new_status = 'sent' and t.status = 'queued' then
    update public.payout_transfers set status = 'sent', paystack_transfer_code = coalesce(p_transfer_code, paystack_transfer_code) where id = t.id;
  end if;
end;
$$;

-- Admins: send a failed payout again (after the caregiver's bank details are sorted out).
create or replace function public.retry_payout(p_payout_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  po public.payouts;
begin
  perform private.require_staff();
  select * into po from public.payouts where id = p_payout_id for update;
  if po.id is null then
    raise exception 'Payout not found' using errcode = 'P0002';
  end if;
  if po.status <> 'failed' then
    raise exception 'Only a failed payout can be sent again' using errcode = 'P0001', hint = 'status';
  end if;
  update public.payouts set status = 'eligible', hold_reason = null where id = po.id;
  perform private.refresh_payout(po.booking_id);
end;
$$;

-- In hold_and_release mode, payouts go out automatically; the manual release is for split mode only.
create or replace function public.release_payouts(p_payout_ids uuid[])
returns table (payouts_released integer, kobo_released bigint)
language plpgsql security definer
set search_path = ''
as $$
declare
  po public.payouts;
  bk public.bookings;
  amount bigint;
begin
  perform private.require_staff();
  if (private.setting_json('payment_mode') #>> '{}') = 'hold_and_release' then
    raise exception 'Payouts are sent automatically from the Loving Keepers balance once they are due' using errcode = 'P0001', hint = 'mode';
  end if;
  payouts_released := 0;
  kobo_released := 0;
  for po in select * from public.payouts where id = any(p_payout_ids) order by created_at for update loop
    if po.status not in ('eligible', 'on_hold') then
      continue;
    end if;
    select * into bk from public.bookings where id = po.booking_id;
    if not (bk.status = 'cancelled' or (po.eligible_at is not null and po.eligible_at <= now())) then
      continue;
    end if;
    amount := po.amount_kobo - po.held_kobo - po.released_kobo;
    if amount <= 0 and not (po.held_kobo = 0 and po.amount_kobo = po.released_kobo) then
      continue;
    end if;
    update public.payouts
    set released_kobo = public.payouts.released_kobo + greatest(amount, 0),
        status = case when public.payouts.held_kobo = 0 then 'released'::public.payout_status else public.payouts.status end,
        released_at = case when public.payouts.held_kobo = 0 then now() else public.payouts.released_at end,
        released_by = private.current_profile_id()
    where id = po.id;
    payouts_released := payouts_released + 1;
    kobo_released := kobo_released + greatest(amount, 0);
  end loop;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Switch to paying from the balance
-- ---------------------------------------------------------------------------
-- The settings check: hold_and_release is now allowed (it used to wait for an escrow partner; Loving
-- Keepers' own Paystack balance does the job), and the settings added in 20261231000021-22 get limits.
create or replace function private.validate_setting(p_key text, v jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r jsonb;
  prev_hours numeric := null;
  prev_share numeric := null;
  k text;
begin
  case p_key
    when 'payment_mode' then
      if v #>> '{}' not in ('split_at_payment', 'hold_and_release') then
        perform private.setting_error(p_key, 'Payment mode must be split_at_payment or hold_and_release');
      end if;
    when 'commission_bps' then
      foreach k in array array['hourly', 'shift', 'weekly', 'monthly'] loop
        if not private.is_int_between(v -> k, 0, 5000) then
          perform private.setting_error(p_key, 'Each commission must be between 0% and 50%');
        end if;
      end loop;
    when 'family_fee_bps' then
      if not (private.is_int_between(v -> 'local', 0, 2000) and private.is_int_between(v -> 'international', 0, 2000)) then
        perform private.setting_error(p_key, 'Fees must be between 0% and 20%');
      end if;
    when 'care_assessment_fee_kobo', 'family_care_circle_monthly_kobo' then
      if not private.is_int_between(v, 0, 10000000) then
        perform private.setting_error(p_key, 'Between ₦0 and ₦100,000');
      end if;
    when 'special_needs_package_uplift_bps' then
      if not private.is_int_between(v, 0, 10000) then perform private.setting_error(p_key, 'Between 0% and 100%'); end if;
    when 'min_hours' then
      if not private.is_int_between(v, 1, 24) then perform private.setting_error(p_key, 'Between 1 and 24 hours'); end if;
    when 'min_lead_time_hours', 'review_window_hours', 'payout_delay_hours' then
      if not private.is_int_between(v, case when p_key = 'review_window_hours' then 1 else 0 end, 168) then
        perform private.setting_error(p_key, 'Between 0 and 168 hours (7 days)');
      end if;
    when 'travel_buffer_minutes', 'check_in_early_minutes' then
      if not private.is_int_between(v, 0, 240) then perform private.setting_error(p_key, 'Between 0 and 240 minutes'); end if;
    when 'offer_response_hours' then
      if not private.is_int_between(v, 1, 72) then perform private.setting_error(p_key, 'Between 1 and 72 hours'); end if;
    when 'check_in_distance_flag_m' then
      if not private.is_int_between(v, 50, 10000) then perform private.setting_error(p_key, 'Between 50 m and 10 km'); end if;
    when 'direct_match_count' then
      if not private.is_int_between(v, 0, 10) then perform private.setting_error(p_key, 'Between 0 and 10 caregivers'); end if;
    when 'review_lead_time_hours' then
      if not private.is_int_between(v, 0, 336) then perform private.setting_error(p_key, 'Between 0 and 336 hours'); end if;
    when 'max_advance_days' then
      if not private.is_int_between(v, 7, 365) then perform private.setting_error(p_key, 'Between 7 and 365 days'); end if;
    when 'admin_reserve_hours' then
      if not private.is_int_between(v, 1, 72) then perform private.setting_error(p_key, 'Between 1 and 72 hours'); end if;
    when 'shortlist_max_send' then
      if not private.is_int_between(v, 1, 3) then perform private.setting_error(p_key, 'Between 1 and 3 profiles'); end if;
    when 'buyout_months_of_pay' then
      if not private.is_int_between(v, 0, 12) then perform private.setting_error(p_key, 'Between 0 and 12 months'); end if;
    when 'signed_url_ttl_seconds' then
      if not private.is_int_between(v, 60, 600) then perform private.setting_error(p_key, 'Between 60 and 600 seconds'); end if;
    when 'document_max_bytes' then
      if not private.is_int_between(v, 1048576, 20971520) then perform private.setting_error(p_key, 'Between 1 MB and 20 MB'); end if;
    when 'reliability' then
      if not (private.is_int_between(v -> 'strikes_to_suspend', 1, 10) and private.is_int_between(v -> 'window_days', 7, 365)) then
        perform private.setting_error(p_key, 'Strikes 1 to 10, over 7 to 365 days');
      end if;
    when 'match_weights' then
      foreach k in array array['experience', 'distance', 'rating', 'completed', 'language', 'history'] loop
        if not private.is_int_between(v -> k, 0, 100) then
          perform private.setting_error(p_key, 'Each weight must be between 0 and 100');
        end if;
      end loop;
    when 'cancellation_rules' then
      if coalesce(jsonb_typeof(v -> 'family'), '') <> 'array' or jsonb_array_length(v -> 'family') = 0 then
        perform private.setting_error(p_key, 'Add at least one family cancellation rule');
      end if;
      -- From most hours before to least: hours fall, the caregiver's share never falls, and a 0-hour rule exists.
      for r in select value from jsonb_array_elements(v -> 'family') order by (value ->> 'min_hours_before')::numeric desc loop
        if not (private.is_int_between(r -> 'min_hours_before', 0, 720) and private.is_int_between(r -> 'caregiver_share_bps', 0, 10000)) then
          perform private.setting_error(p_key, 'Hours 0 to 720 and shares 0% to 100%');
        end if;
        if prev_hours is not null and (r ->> 'min_hours_before')::numeric = prev_hours then
          perform private.setting_error(p_key, 'Two rules have the same number of hours');
        end if;
        if prev_share is not null and (r ->> 'caregiver_share_bps')::numeric < prev_share then
          perform private.setting_error(p_key, 'A later cancellation cannot give the caregiver less than an earlier one');
        end if;
        prev_hours := (r ->> 'min_hours_before')::numeric;
        prev_share := (r ->> 'caregiver_share_bps')::numeric;
      end loop;
      if prev_hours <> 0 then
        perform private.setting_error(p_key, 'Include a rule for 0 hours (late cancellations and no-shows)');
      end if;
      if v ? 'caregiver' and not (private.is_int_between(v #> '{caregiver,refund_bps}', 0, 10000)
                                  and private.is_int_between(v #> '{caregiver,strikes}', 0, 10)) then
        perform private.setting_error(p_key, 'Caregiver cancellations: refund 0% to 100%, strikes 0 to 10');
      end if;
    when 'coordinator_phone' then
      if jsonb_typeof(v) <> 'string' or not (v #>> '{}' = '' or v #>> '{}' ~ '^\+?[0-9]{7,15}$') then
        perform private.setting_error(p_key, 'A phone number like +2348012345678, or empty');
      end if;
    when 'emergency_number' then
      if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^[0-9]{2,6}$' then
        perform private.setting_error(p_key, 'Digits only, for example 112');
      end if;
    when 'agreement_version', 'consent_wording_version' then
      if jsonb_typeof(v) <> 'string' or length(trim(v #>> '{}')) < 3 then
        perform private.setting_error(p_key, 'A version label, for example 2026-12-v2');
      end if;
    when 'app_base_url' then
      if jsonb_typeof(v) <> 'string' or v #>> '{}' !~ '^https://[a-z0-9.-]+$' then
        perform private.setting_error(p_key, 'An https address with no path, for example https://www.lovingkeepers.com');
      end if;
    else
      null; -- keys without rules are free-form
  end case;
end;
$$;

update public.settings set value = '"hold_and_release"' where key = 'payment_mode';

revoke execute on function public.claim_payout_transfers(integer) from public, anon, authenticated;
revoke execute on function public.record_payout_transfer(text, text, text, text) from public, anon, authenticated;
grant execute on function public.claim_payout_transfers(integer) to service_role;
grant execute on function public.record_payout_transfer(text, text, text, text) to service_role;
revoke execute on function public.retry_payout(uuid) from public, anon;
grant execute on function public.retry_payout(uuid) to authenticated;
revoke execute on function private.payout_due_kobo(public.payouts) from public, anon, authenticated;
