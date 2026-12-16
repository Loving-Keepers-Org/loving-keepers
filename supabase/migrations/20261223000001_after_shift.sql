-- Build step 9: after the shift. The family confirms or raises an issue within the review window,
-- ratings and reviews, coordinator decisions on issues, and the payout release queue.
--
-- Flow: the last check-out opens the review window (review_window_hours). The family confirms (the
-- booking completes and the payout is due at once) or raises an issue (only the disputed amount is
-- held). With no issue, the booking completes when the window ends. A coordinator records a decision
-- on each issue; the undisputed part can be released while the dispute is open.

-- ---------------------------------------------------------------------------
-- Payouts: part of a payout can be released while the disputed part is held
-- ---------------------------------------------------------------------------
alter table public.payouts
  add column released_kobo bigint not null default 0 check (released_kobo >= 0);

-- Same rules as step 7, plus: a completed booking (the family confirmed, or the window ended) is due.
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
  due_at timestamptz;
begin
  select * into po from public.payouts where booking_id = p_booking_id for update;
  if po.id is null or po.status in ('released', 'failed') then
    return;
  end if;
  select * into bk from public.bookings where id = p_booking_id;
  select coalesce(sum(i.disputed_kobo), 0) into held from public.issues i
  where i.booking_id = p_booking_id and i.status in ('open', 'investigating');
  held := least(held, greatest(po.amount_kobo - po.released_kobo, 0));

  select count(*) into expected from private.request_slots(bk.request_id);
  select count(*) filter (where v.check_out_at is not null), max(v.check_out_at) into done, last_out
  from public.visits v where v.booking_id = p_booking_id;

  due_at := case
    when bk.status = 'completed' then least(coalesce(bk.completed_at, now()), coalesce(last_out + make_interval(mins => (delay * 60)::integer), now()))
    when bk.status <> 'cancelled' and expected > 0 and done >= expected then last_out + make_interval(mins => (delay * 60)::integer)
  end;

  update public.payouts
  set held_kobo = held,
      eligible_at = due_at,
      status = case
        when held > 0 then 'on_hold'::public.payout_status
        when bk.status = 'cancelled' and po.amount_kobo > po.released_kobo then 'eligible'::public.payout_status
        when due_at is not null and due_at <= now() then 'eligible'::public.payout_status
        else 'pending'::public.payout_status
      end
  where id = po.id;
end;
$$;

create or replace function private.bookings_refresh_payout()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.refresh_payout(new.id);
  return new;
end;
$$;
create trigger bookings_refresh_payout after update of status on public.bookings
  for each row when (new.status is distinct from old.status) execute function private.bookings_refresh_payout();

-- ---------------------------------------------------------------------------
-- The family's review window
-- ---------------------------------------------------------------------------
create or replace function private.open_disputes(p_booking_id uuid)
returns integer
language sql stable security definer
set search_path = ''
as $$
  select count(*)::integer from public.issues i
  where i.booking_id = p_booking_id and i.type in ('complaint', 'dispute') and i.status in ('open', 'investigating');
$$;

create or replace function public.confirm_completion(p_booking_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null or not private.booking_visible_to_family_side(bk.id) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status <> 'review_window' then
    raise exception 'This booking cannot be confirmed now' using errcode = 'P0001', hint = 'status';
  end if;
  if private.open_disputes(bk.id) > 0 then
    raise exception 'A coordinator is looking into your issue. They will close the booking' using errcode = 'P0001', hint = 'status';
  end if;
  update public.bookings set status = 'completed', completed_at = now() where id = bk.id;
end;
$$;

-- A complaint (something was wrong) or a dispute (part of the money should not go to the caregiver).
-- Allowed during care and until the review window ends.
create or replace function public.raise_family_issue(p_booking_id uuid, p_type text, p_description text, p_disputed_kobo bigint default 0)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  new_id uuid;
begin
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null or not private.booking_visible_to_family_side(bk.id) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if p_type not in ('complaint', 'dispute') then
    raise exception 'Choose the kind of issue' using errcode = 'P0001', hint = 'type';
  end if;
  if not (bk.status in ('in_progress', 'issue_raised')
          or (bk.status = 'review_window' and (bk.review_window_ends_at is null or bk.review_window_ends_at > now()))) then
    raise exception 'The time to raise an issue has passed. Contact a coordinator' using errcode = 'P0001', hint = 'status';
  end if;
  if length(trim(coalesce(p_description, ''))) < 10 then
    raise exception 'Tell us what went wrong' using errcode = 'P0001', hint = 'description';
  end if;
  if coalesce(p_disputed_kobo, 0) < 0 or coalesce(p_disputed_kobo, 0) > bk.service_kobo then
    raise exception 'The amount can be at most the care price' using errcode = 'P0001', hint = 'amount';
  end if;
  if p_type = 'dispute' and coalesce(p_disputed_kobo, 0) = 0 then
    raise exception 'Say how much of the care price you dispute' using errcode = 'P0001', hint = 'amount';
  end if;

  insert into public.issues (booking_id, raised_by, type, severity, description, disputed_kobo)
  values (bk.id, private.current_profile_id(), p_type::public.issue_type, 'medium', left(trim(p_description), 2000),
          case when p_type = 'dispute' then p_disputed_kobo else 0 end)
  returning id into new_id;
  if bk.status = 'review_window' then
    update public.bookings set status = 'issue_raised' where id = bk.id;
  end if;
  return new_id;
end;
$$;

-- Windows that ended with nothing open complete the booking (daily job and the payout queue call it).
create or replace function private.complete_due_bookings()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.bookings b set status = 'completed', completed_at = coalesce(b.review_window_ends_at, now())
  where b.status = 'review_window' and b.review_window_ends_at <= now() and private.open_disputes(b.id) = 0;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Daily job (service role): completions first, then payout due dates.
create or replace function public.refresh_due_payouts()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer := 0;
  b uuid;
begin
  perform private.complete_due_bookings();
  for b in select p.booking_id from public.payouts p where p.status in ('pending', 'on_hold') loop
    perform private.refresh_payout(b);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- The same, for a coordinator opening the payout queue, so it is never a day behind.
create or replace function public.refresh_payout_queue()
returns integer
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.require_staff();
  return public.refresh_due_payouts();
end;
$$;

-- ---------------------------------------------------------------------------
-- Coordinator decisions on issues
-- ---------------------------------------------------------------------------
-- p_caregiver_keeps_kobo: how much of the disputed amount still goes to the caregiver. The rest is
-- taken off their payout and returned as family_refund_kobo, for the coordinator to refund.
create or replace function public.resolve_issue(p_issue_id uuid, p_outcome text, p_caregiver_keeps_kobo bigint default null)
returns table (family_refund_kobo bigint, booking_status public.booking_status)
language plpgsql security definer
set search_path = ''
as $$
declare
  iss public.issues;
  po public.payouts;
  keeps bigint;
  cut bigint := 0;
begin
  perform private.require_staff();
  select * into iss from public.issues where id = p_issue_id for update;
  if iss.id is null then
    raise exception 'Issue not found' using errcode = 'P0002';
  end if;
  if iss.status not in ('open', 'investigating') then
    raise exception 'This issue is already closed' using errcode = 'P0001', hint = 'status';
  end if;
  if length(trim(coalesce(p_outcome, ''))) < 5 then
    raise exception 'Write the decision' using errcode = 'P0001', hint = 'outcome';
  end if;
  keeps := coalesce(p_caregiver_keeps_kobo, iss.disputed_kobo);
  if keeps < 0 or keeps > iss.disputed_kobo then
    raise exception 'Between ₦0 and the disputed amount' using errcode = 'P0001', hint = 'keeps';
  end if;

  if iss.booking_id is not null and iss.disputed_kobo > keeps then
    select * into po from public.payouts where booking_id = iss.booking_id for update;
    if po.id is not null then
      cut := least(iss.disputed_kobo - keeps, greatest(po.amount_kobo - po.released_kobo, 0));
      update public.payouts set amount_kobo = amount_kobo - cut where id = po.id;
    else
      cut := iss.disputed_kobo - keeps;
    end if;
  end if;

  update public.issues
  set status = 'resolved', outcome = left(trim(p_outcome), 2000), closed_at = now(),
      owner_id = coalesce(owner_id, private.current_profile_id())
  where id = iss.id;

  if iss.booking_id is not null then
    update public.bookings set status = 'completed', completed_at = now()
    where id = iss.booking_id and status = 'issue_raised' and private.open_disputes(id) = 0;
  end if;

  family_refund_kobo := cut;
  select b.status into booking_status from public.bookings b where b.id = iss.booking_id;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payout release queue
-- ---------------------------------------------------------------------------
-- Releases everything due and not held on the chosen payouts. In split_at_payment mode Paystack has
-- already settled the caregiver's share to their subaccount, so this records that they are paid.
-- In hold_and_release mode it will send the release instruction to the escrow partner (not connected yet).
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
    raise exception 'Releases through the escrow partner are not connected yet' using errcode = 'P0001', hint = 'mode';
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
-- Reviews
-- ---------------------------------------------------------------------------
create or replace function public.submit_review(p_booking_id uuid, p_rating integer, p_comment text default '')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  new_id uuid;
begin
  select * into bk from public.bookings where id = p_booking_id;
  if bk.id is null or bk.family_profile_id is distinct from private.current_profile_id() then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status <> 'completed' then
    raise exception 'You can rate the care once the booking is complete' using errcode = 'P0001', hint = 'status';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose 1 to 5 stars' using errcode = 'P0001', hint = 'rating';
  end if;
  if exists (select 1 from public.reviews r where r.booking_id = bk.id) then
    raise exception 'You already rated this booking' using errcode = 'P0001', hint = 'rating';
  end if;
  insert into public.reviews (booking_id, family_profile_id, caregiver_id, rating, comment)
  values (bk.id, bk.family_profile_id, bk.caregiver_id, p_rating, left(trim(coalesce(p_comment, '')), 1000))
  returning id into new_id;
  return new_id;
end;
$$;

-- Caregivers see their own visible reviews without the family's identity.
create or replace function public.my_reviews()
returns table (rating smallint, comment text, created_at timestamptz, service_name text)
language sql stable security definer
set search_path = ''
as $$
  select r.rating, r.comment, r.created_at, s.name
  from public.reviews r
  join public.bookings b on b.id = r.booking_id
  join public.booking_requests q on q.id = b.request_id
  join public.services s on s.code = q.service_code
  where r.caregiver_id = private.current_caregiver_id() and r.visible
  order by r.created_at desc;
$$;

drop trigger if exists audit_row on public.reviews;
create trigger audit_row after insert or update or delete on public.reviews
  for each row execute function private.audit_row();

-- The family's own issues on their booking, for the booking page (issues RLS shows only what you raised).
create or replace function public.booking_issues(p_booking_id uuid)
returns table (issue_id uuid, type public.issue_type, status public.issue_status, description text, disputed_kobo bigint,
               outcome text, created_at timestamptz, closed_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select i.id, i.type, i.status, i.description, i.disputed_kobo, i.outcome, i.created_at, i.closed_at
  from public.issues i
  where i.booking_id = p_booking_id and i.type in ('complaint', 'dispute')
    and private.booking_visible_to_family_side(p_booking_id)
  order by i.created_at;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.confirm_completion(uuid) from public, anon;
revoke execute on function public.raise_family_issue(uuid, text, text, bigint) from public, anon;
revoke execute on function public.refresh_payout_queue() from public, anon;
revoke execute on function public.resolve_issue(uuid, text, bigint) from public, anon;
revoke execute on function public.release_payouts(uuid[]) from public, anon;
revoke execute on function public.submit_review(uuid, integer, text) from public, anon;
revoke execute on function public.my_reviews() from public, anon;
revoke execute on function public.booking_issues(uuid) from public, anon;
revoke execute on function public.refresh_due_payouts() from public, anon, authenticated;
grant execute on function public.confirm_completion(uuid) to authenticated;
grant execute on function public.raise_family_issue(uuid, text, text, bigint) to authenticated;
grant execute on function public.refresh_payout_queue() to authenticated;
grant execute on function public.resolve_issue(uuid, text, bigint) to authenticated;
grant execute on function public.release_payouts(uuid[]) to authenticated;
grant execute on function public.submit_review(uuid, integer, text) to authenticated;
grant execute on function public.my_reviews() to authenticated;
grant execute on function public.booking_issues(uuid) to authenticated;
grant execute on function public.refresh_due_payouts() to service_role;
