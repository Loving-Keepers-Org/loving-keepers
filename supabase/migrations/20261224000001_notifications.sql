-- Build step 10: email and SMS for every event in the PRD list.
--
-- An outbox: triggers on the tables where things happen queue rows in `notifications` (one per
-- person per channel, with a dedupe key so nothing is sent twice). The app's sender
-- (/api/cron/notify) renders each row from src/lib/notify/templates and sends it. It runs right after
-- user actions and every 5 minutes from pg_cron, which also queues the 24-hour and 2-hour reminders.
--
-- Events: application received, approved, new offer, profiles ready to choose, no match, booking
-- confirmed (both sides, with the family's receipt), reminders 24 h and 2 h before, check-in and
-- check-out, payout released, issue raised and decided, cancellation, refund sent.

-- ---------------------------------------------------------------------------
-- Outbox columns
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column to_address text,
  add column dedupe_key text,
  add column attempts integer not null default 0,
  add column claimed_at timestamptz,
  add column send_after timestamptz not null default now();
create unique index notifications_dedupe on public.notifications (dedupe_key) where dedupe_key is not null;
create index notifications_queue on public.notifications (send_after) where status = 'queued';

insert into public.settings (key, value, is_public, description)
values ('app_base_url', '"https://www.lovingkeepers.com"', false,
        'Address the scheduler calls to send queued messages (/api/cron/notify).')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Queueing helpers
-- ---------------------------------------------------------------------------
-- One row per channel the person can be reached on. Suspended or deleted accounts get nothing.
create or replace function private.enqueue(p_profile_id uuid, p_template text, p_payload jsonb, p_key text,
                                           p_channels text[] default array['email', 'sms'])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.profiles;
  ch text;
  addr text;
begin
  select * into p from public.profiles where id = p_profile_id;
  if p.id is null or p.status <> 'active' then
    return;
  end if;
  foreach ch in array p_channels loop
    addr := case ch when 'email' then nullif(trim(p.email), '') when 'sms' then nullif(trim(p.phone), '') end;
    if addr is not null then
      insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
      values (p.id, ch::public.notification_channel, p_template,
              p_payload || jsonb_build_object('to_first', split_part(trim(p.full_name), ' ', 1)),
              addr, p_key || ':' || p.id || ':' || ch)
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
    end if;
  end loop;
end;
$$;

-- Coordinators and admins: email only, so a busy day does not become a stream of texts.
create or replace function private.enqueue_staff(p_template text, p_payload jsonb, p_key text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  s uuid;
begin
  for s in select id from public.profiles where role in ('coordinator', 'admin') and status = 'active' loop
    perform private.enqueue(s, p_template, p_payload, p_key, array['email']);
  end loop;
end;
$$;

-- Everything a booking message may need. Templates choose what to show to whom.
create or replace function private.booking_payload(p_booking_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'booking_id', b.id, 'request_id', b.request_id, 'service', s.name,
    'recipient', split_part(trim(cr.name), ' ', 1), 'area', a.name,
    'start_at', b.start_at, 'end_at', b.end_at,
    'caregiver_first', split_part(trim(cp.full_name), ' ', 1), 'caregiver_name', cp.full_name,
    'family_first', split_part(trim(fp.full_name), ' ', 1),
    'service_kobo', b.service_kobo, 'caregiver_net_kobo', b.caregiver_net_kobo,
    'visits', (select count(*) from private.request_slots(b.request_id)))
  from public.bookings b
  join public.booking_requests r on r.id = b.request_id
  join public.services s on s.code = r.service_code
  join public.care_recipients cr on cr.id = b.care_recipient_id
  join public.caregivers c on c.id = b.caregiver_id
  join public.profiles cp on cp.id = c.profile_id
  join public.profiles fp on fp.id = b.family_profile_id
  left join public.service_areas a on a.id = cr.area_id
  where b.id = p_booking_id;
$$;

-- The family and the care circle members who asked for updates.
create or replace function private.update_recipients(p_booking_id uuid)
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select b.family_profile_id from public.bookings b where b.id = p_booking_id
  union
  select ac.contact_profile_id from public.bookings b
  join public.authorised_contacts ac on ac.care_recipient_id = b.care_recipient_id
  where b.id = p_booking_id and ac.contact_profile_id is not null and ac.accepted_at is not null
    and ac.revoked_at is null and ac.can_view_updates;
$$;

create or replace function private.caregiver_profile(p_caregiver_id uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select profile_id from public.caregivers where id = p_caregiver_id;
$$;

-- ---------------------------------------------------------------------------
-- Caregiver applications
-- ---------------------------------------------------------------------------
create or replace function private.notify_caregivers()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.application_submitted_at is not null and old.application_submitted_at is null then
    perform private.enqueue(new.profile_id, 'application_received', '{}'::jsonb, 'application_received:' || new.id);
  end if;
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform private.enqueue(new.profile_id, 'caregiver_approved', '{}'::jsonb,
      'caregiver_approved:' || new.id || ':' || extract(epoch from now())::bigint);
  end if;
  return new;
end;
$$;
create trigger notify_caregivers after update of application_submitted_at, status on public.caregivers
  for each row execute function private.notify_caregivers();

-- ---------------------------------------------------------------------------
-- Requests: profiles to choose from, or no match
-- ---------------------------------------------------------------------------
create or replace function private.notify_requests()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
begin
  if new.status = old.status then
    return new;
  end if;
  select jsonb_build_object('request_id', new.id, 'service', s.name, 'recipient', split_part(trim(cr.name), ' ', 1),
                            'start_at', new.start_at, 'reason', coalesce(new.no_match_reason, ''),
                            'profiles', (select count(*) from public.shortlists sl where sl.request_id = new.id and sl.sent_to_family_at is not null))
  into pl
  from public.services s, public.care_recipients cr
  where s.code = new.service_code and cr.id = new.care_recipient_id;
  if new.status = 'shortlisted' and old.status = 'requested' then
    perform private.enqueue(new.family_profile_id, 'shortlist_ready', pl, 'shortlist_ready:' || new.id);
  elsif new.status = 'no_match' then
    perform private.enqueue(new.family_profile_id, 'no_match', pl, 'no_match:' || new.id);
  end if;
  return new;
end;
$$;
create trigger notify_requests after update of status on public.booking_requests
  for each row execute function private.notify_requests();

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
create or replace function private.notify_offers()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status = 'sent' then
    perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'offer_new',
      private.booking_payload(new.booking_id) || jsonb_build_object('expires_at', new.expires_at), 'offer_new:' || new.id);
  end if;
  return new;
end;
$$;
create trigger notify_offers after insert on public.offers
  for each row execute function private.notify_offers();

-- ---------------------------------------------------------------------------
-- Bookings: confirmed (with the family's receipt) and cancelled
-- ---------------------------------------------------------------------------
create or replace function private.notify_bookings()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
  who uuid;
  paid bigint;
  refunded bigint;
  ref text;
begin
  if new.status = old.status then
    return new;
  end if;
  pl := private.booking_payload(new.id);

  if new.status = 'confirmed' and old.status = 'awaiting_payment' then
    select p.amount_kobo, p.paystack_reference into paid, ref from public.payments p
    where p.booking_id = new.id and p.status in ('paid', 'partially_refunded', 'refunded')
    order by p.confirms_booking desc, p.paid_at limit 1;
    perform private.enqueue(new.family_profile_id, 'booking_confirmed_family',
      pl || jsonb_build_object('paid_kobo', coalesce(paid, 0), 'reference', coalesce(ref, '')), 'booking_confirmed:' || new.id);
    perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'booking_confirmed_caregiver', pl, 'booking_confirmed:' || new.id);

  elsif new.status = 'cancelled' then
    if old.status = 'awaiting_payment' then
      -- Never paid: only the caregiver, whose offer is withdrawn.
      perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'booking_cancelled',
        pl || jsonb_build_object('paid', false), 'booking_cancelled:' || new.id);
    else
      select coalesce(sum(x.amount_kobo), 0) into refunded from public.refunds x
      join public.payments p on p.id = x.payment_id
      where p.booking_id = new.id and x.status in ('pending', 'processed');
      pl := pl || jsonb_build_object('paid', true, 'refund_kobo', refunded, 'reason', coalesce(new.cancellation_reason, ''),
                                     'caregiver_share_kobo', (select po.amount_kobo from public.payouts po where po.booking_id = new.id));
      for who in select private.update_recipients(new.id) loop
        perform private.enqueue(who, 'booking_cancelled_family', pl, 'booking_cancelled:' || new.id);
      end loop;
      perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'booking_cancelled', pl, 'booking_cancelled:' || new.id);
    end if;
  end if;
  return new;
end;
$$;
create trigger notify_bookings after update of status on public.bookings
  for each row execute function private.notify_bookings();

-- ---------------------------------------------------------------------------
-- Visits: check-in and check-out (family and care circle)
-- ---------------------------------------------------------------------------
create or replace function private.notify_visits()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
  who uuid;
  expected integer;
  done integer;
  bk public.bookings;
begin
  select * into bk from public.bookings where id = new.booking_id;
  pl := private.booking_payload(new.booking_id) || jsonb_build_object('visit_id', new.id);
  if tg_op = 'INSERT' and new.check_in_at is not null then
    for who in select private.update_recipients(new.booking_id) loop
      perform private.enqueue(who, 'checked_in', pl || jsonb_build_object('at', new.check_in_at), 'checked_in:' || new.id);
    end loop;
  end if;
  if new.check_out_at is not null and (tg_op = 'INSERT' or old.check_out_at is null) then
    select count(*) into expected from private.request_slots(bk.request_id);
    select count(*) into done from public.visits v where v.booking_id = new.booking_id and v.check_out_at is not null;
    pl := pl || jsonb_build_object('at', new.check_out_at, 'note', new.caregiver_note, 'last', done >= expected,
      'review_until', now() + make_interval(mins => (coalesce(private.setting_num('review_window_hours'), 24) * 60)::integer));
    for who in select private.update_recipients(new.booking_id) loop
      perform private.enqueue(who, 'checked_out', pl, 'checked_out:' || new.id);
    end loop;
  end if;
  return new;
end;
$$;
create trigger notify_visits after insert or update of check_out_at on public.visits
  for each row execute function private.notify_visits();

-- ---------------------------------------------------------------------------
-- Payouts: released (also each part released while a dispute is open)
-- ---------------------------------------------------------------------------
create or replace function private.notify_payouts()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.released_kobo > old.released_kobo then
    perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'payout_released',
      private.booking_payload(new.booking_id) || jsonb_build_object(
        'amount_kobo', new.released_kobo - old.released_kobo, 'held_kobo', new.held_kobo, 'complete', new.status = 'released'),
      'payout_released:' || new.id || ':' || new.released_kobo);
  end if;
  return new;
end;
$$;
create trigger notify_payouts after update of released_kobo on public.payouts
  for each row execute function private.notify_payouts();

-- ---------------------------------------------------------------------------
-- Issues: complaints and disputes (incidents and emergencies are alerted at once in step 8)
-- ---------------------------------------------------------------------------
create or replace function private.notify_issues()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
  bk public.bookings;
begin
  if new.type not in ('complaint', 'dispute') or new.booking_id is null then
    return new;
  end if;
  select * into bk from public.bookings where id = new.booking_id;
  pl := private.booking_payload(new.booking_id) || jsonb_build_object(
    'issue_id', new.id, 'type', new.type, 'disputed_kobo', new.disputed_kobo, 'outcome', coalesce(new.outcome, ''));
  if tg_op = 'INSERT' then
    perform private.enqueue_staff('issue_raised_staff', pl || jsonb_build_object('description', new.description), 'issue_raised:' || new.id);
    perform private.enqueue(private.caregiver_profile(bk.caregiver_id), 'issue_raised_caregiver', pl, 'issue_raised:' || new.id);
  elsif new.status in ('resolved', 'closed') and old.status in ('open', 'investigating') then
    perform private.enqueue(new.raised_by, 'issue_decided', pl || jsonb_build_object('side', 'family'), 'issue_decided:' || new.id);
    perform private.enqueue(private.caregiver_profile(bk.caregiver_id), 'issue_decided',
      pl || jsonb_build_object('side', 'caregiver', 'net_kobo', (select po.amount_kobo from public.payouts po where po.booking_id = bk.id)),
      'issue_decided:' || new.id);
  end if;
  return new;
end;
$$;
create trigger notify_issues after insert or update of status on public.issues
  for each row execute function private.notify_issues();

-- ---------------------------------------------------------------------------
-- Refunds: sent back
-- ---------------------------------------------------------------------------
create or replace function private.notify_refunds()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pay public.payments;
begin
  if new.status = 'processed' and old.status is distinct from 'processed' then
    select * into pay from public.payments where id = new.payment_id;
    perform private.enqueue(pay.payer_profile_id, 'refund_sent',
      private.booking_payload(pay.booking_id) || jsonb_build_object('amount_kobo', new.amount_kobo, 'reference', pay.paystack_reference),
      'refund_sent:' || new.id);
  end if;
  return new;
end;
$$;
create trigger notify_refunds after update of status on public.refunds
  for each row execute function private.notify_refunds();

-- ---------------------------------------------------------------------------
-- Reminders: 24 hours and 2 hours before each visit (caregiver and family)
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_reminders()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
  kind text;
  pl jsonb;
begin
  for r in
    select b.id as booking_id, b.family_profile_id, b.caregiver_id, sl.slot_start, sl.slot_end
    from public.bookings b
    join public.offers o on o.booking_id = b.id and o.status = 'accepted'
    cross join lateral private.request_slots(b.request_id) sl
    where b.status in ('confirmed', 'in_progress')
      and sl.slot_start > now() and sl.slot_start <= now() + interval '24 hours'
      and not exists (select 1 from public.visits v where v.booking_id = b.id and v.slot_start = sl.slot_start)
  loop
    kind := case when r.slot_start > now() + interval '2 hours' then 'reminder_24h' else 'reminder_2h' end;
    pl := private.booking_payload(r.booking_id) || jsonb_build_object('slot_start', r.slot_start, 'slot_end', r.slot_end);
    perform private.enqueue(private.caregiver_profile(r.caregiver_id), kind, pl || jsonb_build_object('side', 'caregiver'),
      kind || ':' || r.booking_id || ':' || extract(epoch from r.slot_start)::bigint);
    perform private.enqueue(r.family_profile_id, kind, pl || jsonb_build_object('side', 'family'),
      kind || ':' || r.booking_id || ':' || extract(epoch from r.slot_start)::bigint);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- The sender's side (service role only)
-- ---------------------------------------------------------------------------
-- Takes up to p_limit due messages. A message claimed by a sender that died is taken again after 10 minutes.
create or replace function public.claim_notifications(p_limit integer default 50)
returns setof public.notifications
language sql security definer
set search_path = ''
as $$
  update public.notifications n
  set claimed_at = now(), attempts = n.attempts + 1
  where n.id in (
    select x.id from public.notifications x
    where x.status = 'queued' and x.send_after <= now() and x.to_address is not null
      and (x.claimed_at is null or x.claimed_at < now() - interval '10 minutes')
    order by x.send_after
    limit greatest(least(coalesce(p_limit, 50), 200), 1)
    for update skip locked
  )
  returning n.*;
$$;

-- Sent, or failed: retried twice (after 5, then 10 minutes) unless retrying cannot help.
create or replace function public.finish_notification(p_id uuid, p_ok boolean, p_provider_ref text, p_error text, p_retry boolean)
returns void
language sql security definer
set search_path = ''
as $$
  update public.notifications n
  set status = case when p_ok then 'sent'::public.notification_status
                    when p_retry and n.attempts < 3 then 'queued'::public.notification_status
                    else 'failed'::public.notification_status end,
      sent_at = case when p_ok then now() end,
      provider_ref = p_provider_ref,
      error = case when p_ok then null else left(p_error, 300) end,
      claimed_at = null,
      send_after = case when not p_ok and p_retry then now() + make_interval(mins => 5 * n.attempts) else n.send_after end
  where n.id = p_id;
$$;

-- The scheduler's bearer token lives in Supabase Vault. The daily job (which Vercel calls with
-- CRON_SECRET) keeps it in step, so the secret is never written into a migration.
create or replace function public.sync_cron_secret(p_secret text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  existing uuid;
begin
  if length(coalesce(p_secret, '')) < 32 then
    raise exception 'Secret too short' using errcode = 'P0001';
  end if;
  select id into existing from vault.secrets where name = 'lk_cron_secret';
  if existing is null then
    perform vault.create_secret(p_secret, 'lk_cron_secret', 'Bearer token pg_cron sends to /api/cron/notify');
  elsif (select decrypted_secret from vault.decrypted_secrets where id = existing) is distinct from p_secret then
    perform vault.update_secret(existing, p_secret);
  end if;
end;
$$;

-- Is the 5-minute sender scheduled, and does it have its token? (The daily job reports this.)
create or replace function public.scheduler_status()
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  scheduled boolean := false;
  secret boolean := false;
begin
  begin
    execute 'select exists (select 1 from cron.job where jobname = ''lk-send-notifications'')' into scheduled;
  exception when others then
    scheduled := false;
  end;
  begin
    execute 'select exists (select 1 from vault.secrets where name = ''lk_cron_secret'')' into secret;
  exception when others then
    secret := false;
  end;
  return jsonb_build_object('scheduled', scheduled, 'secret_set', secret,
    'queued', (select count(*) from public.notifications where status = 'queued'),
    'failed_24h', (select count(*) from public.notifications where status = 'failed' and updated_at > now() - interval '24 hours'));
end;
$$;
revoke execute on function public.scheduler_status() from public, anon, authenticated;
grant execute on function public.scheduler_status() to service_role;

revoke execute on function public.enqueue_reminders() from public, anon, authenticated;
revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;
revoke execute on function public.finish_notification(uuid, boolean, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.sync_cron_secret(text) from public, anon, authenticated;
grant execute on function public.enqueue_reminders() to service_role;
grant execute on function public.claim_notifications(integer) to service_role;
grant execute on function public.finish_notification(uuid, boolean, text, text, boolean) to service_role;
grant execute on function public.sync_cron_secret(text) to service_role;

-- ---------------------------------------------------------------------------
-- Every 5 minutes, pg_cron asks the app to send (Supabase only; skipped where pg_cron is missing)
-- ---------------------------------------------------------------------------
do $outer$
begin
  begin
    create extension if not exists pg_cron;
    create extension if not exists pg_net with schema extensions;
  exception when others then
    raise notice 'Scheduler not available here (%): messages are sent after actions and by the daily job only', sqlerrm;
    return;
  end;
  begin
    perform cron.unschedule('lk-send-notifications');
  exception when others then
    null;
  end;
  perform cron.schedule('lk-send-notifications', '*/5 * * * *', $job$
    select net.http_post(
      url := (select value #>> '{}' from public.settings where key = 'app_base_url') || '/api/cron/notify',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'lk_cron_secret'), '')),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
end;
$outer$;
