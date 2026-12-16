-- Build step 11: admin console. Booking board filters (indexes), replacing a caregiver, the issues
-- and incidents log, a validated settings editor, and the audit log viewer.

-- ---------------------------------------------------------------------------
-- Settings: every known key is checked in the database too, whoever writes it
-- ---------------------------------------------------------------------------
create or replace function private.setting_error(p_key text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'P0001', hint = p_key;
end;
$$;

create or replace function private.is_int_between(v jsonb, lo numeric, hi numeric)
returns boolean
language sql immutable
set search_path = ''
as $$
  -- A missing value (null) is never valid, so callers can use "if not ..." safely.
  select coalesce(jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric = trunc((v #>> '{}')::numeric)
         and (v #>> '{}')::numeric between lo and hi, false);
$$;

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
      if v #>> '{}' = 'hold_and_release' then
        perform private.setting_error(p_key, 'Hold and release needs the escrow partner, which is not connected yet');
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

create or replace function private.settings_before_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.validate_setting(new.key, new.value);
  new.updated_by := coalesce(private.current_profile_id(), new.updated_by);
  return new;
end;
$$;
create trigger settings_before_write before insert or update of value on public.settings
  for each row execute function private.settings_before_write();

-- ---------------------------------------------------------------------------
-- Issues and incidents log
-- ---------------------------------------------------------------------------
-- Owner, severity, "investigating", and notes (appended with who and when, never rewritten).
create or replace function public.update_issue(
  p_issue_id uuid, p_owner_id uuid default null, p_severity text default null, p_investigating boolean default null, p_note text default ''
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  iss public.issues;
  me public.profiles;
begin
  perform private.require_staff();
  select * into iss from public.issues where id = p_issue_id for update;
  if iss.id is null then
    raise exception 'Issue not found' using errcode = 'P0002';
  end if;
  if iss.status in ('resolved', 'closed') and (p_owner_id is not null or p_severity is not null or p_investigating is not null) then
    raise exception 'This issue is closed. Add a note instead' using errcode = 'P0001', hint = 'status';
  end if;
  if p_owner_id is not null and not exists (
    select 1 from public.profiles p where p.id = p_owner_id and p.role in ('coordinator', 'admin') and p.status = 'active') then
    raise exception 'The owner must be a coordinator or admin' using errcode = 'P0001', hint = 'owner';
  end if;
  if p_severity is not null and p_severity not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Choose a severity' using errcode = 'P0001', hint = 'severity';
  end if;
  select * into me from public.profiles where id = private.current_profile_id();
  update public.issues
  set owner_id = coalesce(p_owner_id, owner_id),
      severity = coalesce(p_severity::public.issue_severity, severity),
      status = case when p_investigating is true and status = 'open' then 'investigating'::public.issue_status
                    when p_investigating is false and status = 'investigating' then 'open'::public.issue_status
                    else status end,
      notes = case when length(trim(coalesce(p_note, ''))) > 0
                   then notes || case when notes = '' then '' else E'\n\n' end
                        || to_char(now() at time zone 'Africa/Lagos', 'DD Mon YYYY HH24:MI') || ', ' || coalesce(me.full_name, 'Staff') || ': '
                        || left(trim(p_note), 2000)
                   else notes end
  where id = iss.id;
end;
$$;

-- An issue reported by phone or WhatsApp, logged by a coordinator against a booking.
create or replace function public.log_issue(
  p_booking_id uuid, p_type text, p_severity text, p_description text, p_disputed_kobo bigint default 0
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  new_id uuid;
begin
  perform private.require_staff();
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if p_type not in ('complaint', 'dispute', 'incident') then
    raise exception 'Choose complaint, dispute or incident' using errcode = 'P0001', hint = 'type';
  end if;
  if p_severity not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Choose a severity' using errcode = 'P0001', hint = 'severity';
  end if;
  if length(trim(coalesce(p_description, ''))) < 10 then
    raise exception 'Describe what was reported' using errcode = 'P0001', hint = 'description';
  end if;
  if coalesce(p_disputed_kobo, 0) < 0 or coalesce(p_disputed_kobo, 0) > bk.service_kobo then
    raise exception 'The disputed amount can be at most the care price' using errcode = 'P0001', hint = 'amount';
  end if;
  if p_type = 'dispute' and coalesce(p_disputed_kobo, 0) = 0 then
    raise exception 'Enter the disputed amount' using errcode = 'P0001', hint = 'amount';
  end if;
  insert into public.issues (booking_id, raised_by, owner_id, type, severity, description, disputed_kobo)
  values (bk.id, private.current_profile_id(), private.current_profile_id(), p_type::public.issue_type, p_severity::public.issue_severity,
          left(trim(p_description), 2000), case when p_type = 'dispute' then p_disputed_kobo else 0 end)
  returning id into new_id;
  if bk.status = 'review_window' and p_type in ('complaint', 'dispute') then
    update public.bookings set status = 'issue_raised' where id = bk.id;
  end if;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Replacing the caregiver on a booking
-- ---------------------------------------------------------------------------
alter table public.reconciliation_flags drop constraint if exists reconciliation_flags_kind_check;
alter table public.reconciliation_flags add constraint reconciliation_flags_kind_check check (kind in (
  'missing_payment', 'amount_mismatch', 'not_in_paystack', 'card_country', 'extra_payment', 'refund_failed', 'replacement_after_split'
));

-- The new caregiver must pass the same checks as matching (service, area, every visit free, not
-- blocked or suspended). They get a fresh offer. If the family already paid in split mode, Paystack
-- settled the share to the first caregiver, so a money flag is raised for the admin to sort out.
create or replace function public.replace_caregiver(p_booking_id uuid, p_new_caregiver_id uuid, p_reason text, p_strike boolean default false)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  old_cg uuid;
  rel jsonb := private.setting_json('reliability');
  recent integer;
  paid boolean;
  new_offer uuid;
begin
  perform private.require_staff();
  select * into bk from public.bookings where id = p_booking_id for update;
  if bk.id is null then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if bk.status not in ('awaiting_payment', 'confirmed') or bk.start_at <= now() then
    raise exception 'Only a booking that has not started can get a new caregiver' using errcode = 'P0001', hint = 'status';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Write the reason' using errcode = 'P0001', hint = 'reason';
  end if;
  if p_new_caregiver_id = bk.caregiver_id then
    raise exception 'Choose a different caregiver' using errcode = 'P0001', hint = 'caregiver';
  end if;
  if not exists (select 1 from private.match_rows(bk.request_id) m where m.caregiver_id = p_new_caregiver_id) then
    raise exception 'That caregiver is not available or not suitable for every visit' using errcode = 'P0001', hint = 'caregiver';
  end if;

  old_cg := bk.caregiver_id;
  paid := bk.status = 'confirmed';
  update public.offers set status = 'expired', responded_at = coalesce(responded_at, now())
  where booking_id = bk.id and status in ('sent', 'accepted');
  update public.bookings set caregiver_id = p_new_caregiver_id where id = bk.id;
  update public.payouts set caregiver_id = p_new_caregiver_id where booking_id = bk.id and status not in ('released', 'failed');
  update public.shortlists set chosen = false where request_id = bk.request_id and caregiver_id = old_cg;
  insert into public.offers (booking_id, caregiver_id, expires_at)
  values (bk.id, p_new_caregiver_id, private.offer_expiry(bk.start_at))
  returning id into new_offer;

  if p_strike then
    insert into public.caregiver_strikes (caregiver_id, booking_id, reason, created_by)
    values (old_cg, bk.id, left(trim(p_reason), 500), private.current_profile_id());
    select count(*) into recent from public.caregiver_strikes s
    where s.caregiver_id = old_cg and s.created_at > now() - make_interval(days => coalesce((rel ->> 'window_days')::integer, 90));
    update public.caregivers set reliability_strikes = recent where id = old_cg;
    if recent >= coalesce((rel ->> 'strikes_to_suspend')::integer, 3)
       and (select c.status from public.caregivers c where c.id = old_cg) = 'approved' then
      perform public.move_caregiver_stage(old_cg, 'suspended',
        recent || ' reliability strikes in ' || coalesce((rel ->> 'window_days')::integer, 90) || ' days. Review before they work again.');
    end if;
  end if;

  if paid and (private.setting_json('payment_mode') #>> '{}') = 'split_at_payment' then
    perform private.flag('replacement_after_split', null, null, bk.id,
      jsonb_build_object('previous_caregiver_id', old_cg, 'new_caregiver_id', p_new_caregiver_id,
                         'caregiver_net_kobo', bk.caregiver_net_kobo, 'reason', left(trim(p_reason), 500)));
  end if;
  return new_offer;
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit log: indexes for the viewer's filters
-- ---------------------------------------------------------------------------
create index if not exists audit_log_created_at on public.audit_log (created_at desc);
create index if not exists audit_log_entity on public.audit_log (entity, created_at desc);
create index if not exists audit_log_entity_id on public.audit_log (entity_id);
create index if not exists bookings_start_at on public.bookings (start_at);

revoke execute on function public.update_issue(uuid, uuid, text, boolean, text) from public, anon;
revoke execute on function public.log_issue(uuid, text, text, text, bigint) from public, anon;
revoke execute on function public.replace_caregiver(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.update_issue(uuid, uuid, text, boolean, text) to authenticated;
grant execute on function public.log_issue(uuid, text, text, text, bigint) to authenticated;
grant execute on function public.replace_caregiver(uuid, uuid, text, boolean) to authenticated;

-- Every value already stored must pass the new rules, or this migration stops here.
do $$
declare
  s record;
begin
  for s in select key, value from public.settings loop
    perform private.validate_setting(s.key, s.value);
  end loop;
end;
$$;
