-- 1. Outbox fix: claim_notifications could take more messages than asked for.
-- 2. Google sign-in: accounts made without the sign-up form finish setting up first.
-- 3. More notifications: caregiver stages, documents, services, strikes, replacements, request
--    received, review request, care circle replies, welcome, staff alerts, and daily notices
--    (documents about to expire, applications left unfinished).

-- ---------------------------------------------------------------------------
-- 1. Outbox: pick the batch once
-- ---------------------------------------------------------------------------
-- `where id in (select ... limit n for update skip locked)` lets Postgres run the inner select more
-- than once during the update; each run skips the rows already locked, so more than n were claimed.
-- A materialized CTE runs once.
create or replace function public.claim_notifications(p_limit integer default 50)
returns setof public.notifications
language sql security definer
set search_path = ''
as $$
  with picked as materialized (
    select x.id from public.notifications x
    where x.status = 'queued' and x.send_after <= now() and x.to_address is not null
      and (x.claimed_at is null or x.claimed_at < now() - interval '10 minutes')
    order by x.send_after
    limit greatest(least(coalesce(p_limit, 50), 200), 1)
    for update skip locked
  )
  update public.notifications n
  set claimed_at = now(), attempts = n.attempts + 1
  from picked
  where n.id = picked.id
  returning n.*;
$$;

-- ---------------------------------------------------------------------------
-- 2. Accounts made with Google finish setting up
-- ---------------------------------------------------------------------------
-- The sign-up form always sends a role, country and phone. Google sends none of them, so the
-- person is asked once, on /welcome, whether they are booking care or applying to work.
alter table public.profiles add column setup_required boolean not null default false;

create or replace function private.mark_setup_required()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.setup_required := coalesce(
    (select u.raw_user_meta_data ->> 'role' is null from auth.users u where u.id = new.user_id), false);
  return new;
end;
$$;
create trigger mark_setup_required before insert on public.profiles
  for each row execute function private.mark_setup_required();

-- Same rules as before, plus: the setup step (a trusted function) may set role, country and phone
-- once, and nobody else may change setup_required.
create or replace function private.guard_profiles()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  setup boolean := private.in_trusted_rpc() and old.setup_required and not new.setup_required;
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'profiles.user_id cannot change' using errcode = '42501';
  end if;
  if new.role is distinct from old.role and not (not private.is_end_user_request() or private.is_admin() or setup) then
    raise exception 'only an admin can change a role' using errcode = '42501';
  end if;
  if not private.is_privileged() and (
       new.status is distinct from old.status
    or new.phone_verified is distinct from old.phone_verified
    or new.email is distinct from old.email
    or (new.phone is distinct from old.phone and not setup)
  ) then
    raise exception 'this profile field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  if new.setup_required is distinct from old.setup_required and not (private.is_privileged() or setup) then
    raise exception 'this profile field can only be changed by Loving Keepers' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Welcome email, once per person.
create or replace function private.queue_welcome(p_profile_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.user_role;
begin
  select role into r from public.profiles where id = p_profile_id;
  if r in ('family', 'caregiver') then
    perform private.enqueue(p_profile_id, 'welcome', jsonb_build_object('side', r::text), 'welcome:' || p_profile_id, array['email']);
  end if;
end;
$$;

-- The one-time setup for an account made with Google.
create or replace function public.complete_account_setup(p_role text, p_country text, p_phone text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := private.current_profile_id();
  p public.profiles;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  select * into p from public.profiles where id = me;
  if p.id is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not p.setup_required or p.role not in ('family', 'caregiver') then
    -- Staff (promoted after signing up with Google) never pick a side.
    raise exception 'This account is already set up' using errcode = 'P0001', hint = 'done';
  end if;
  if p_role not in ('family', 'caregiver') then
    raise exception 'Choose booking care or working as a caregiver' using errcode = 'P0001', hint = 'role';
  end if;
  if coalesce(p_country, '') !~ '^[A-Z]{2}$' then
    raise exception 'Choose the country you live in' using errcode = 'P0001', hint = 'country';
  end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then
    raise exception 'Enter a mobile number with its country code' using errcode = 'P0001', hint = 'phone';
  end if;

  perform set_config('lk.trusted_rpc', 'on', true);
  update public.profiles
     set role = p_role::public.user_role, country = p_country, phone = coalesce(v_phone, phone), setup_required = false
   where id = me;
  perform set_config('lk.trusted_rpc', '', true);

  if p_role = 'caregiver' then
    insert into public.caregivers (profile_id) select me where not exists (select 1 from public.caregivers c where c.profile_id = me);
  end if;
  perform private.queue_welcome(me);
end;
$$;
revoke execute on function public.complete_account_setup(text, text, text) from public, anon;
grant execute on function public.complete_account_setup(text, text, text) to authenticated;

-- Welcome: when the email is confirmed, or straight away if it already is (Google, or confirmation off).
create or replace function private.welcome_on_confirm()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.profiles;
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    select * into p from public.profiles where user_id = new.id;
    if p.id is not null and not p.setup_required then
      perform private.queue_welcome(p.id);
    end if;
  end if;
  return new;
end;
$$;
create trigger welcome_on_confirm after update of email_confirmed_at on auth.users
  for each row execute function private.welcome_on_confirm();

create or replace function private.welcome_on_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not new.setup_required and exists (select 1 from auth.users u where u.id = new.user_id and u.email_confirmed_at is not null) then
    perform private.queue_welcome(new.id);
  end if;
  return new;
end;
$$;
create trigger welcome_on_profile after insert on public.profiles
  for each row execute function private.welcome_on_profile();

-- ---------------------------------------------------------------------------
-- 3. More notifications
-- ---------------------------------------------------------------------------
-- Caregiver stages the applicant would otherwise not hear about, and new applications for staff.
-- (Approved is already sent by notify_caregivers.) The coordinator's reason stays staff-only.
create or replace function private.notify_caregiver_stages()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  stamp text := extract(epoch from now())::bigint::text;
  pl jsonb;
begin
  if new.application_submitted_at is not null and old.application_submitted_at is null then
    select jsonb_build_object('caregiver_id', new.id, 'caregiver_name', p.full_name) into pl
    from public.profiles p where p.id = new.profile_id;
    perform private.enqueue_staff('application_submitted_staff', pl, 'application_submitted:' || new.id);
  end if;
  if new.status is distinct from old.status then
    if new.status = 'interview' and old.status = 'checks' then
      perform private.enqueue(new.profile_id, 'caregiver_interview', '{}'::jsonb, 'caregiver_interview:' || new.id || ':' || stamp);
    elsif new.status = 'rejected' then
      perform private.enqueue(new.profile_id, 'caregiver_rejected', '{}'::jsonb, 'caregiver_rejected:' || new.id);
    elsif new.status = 'suspended' then
      perform private.enqueue(new.profile_id, 'caregiver_suspended', '{}'::jsonb, 'caregiver_suspended:' || new.id || ':' || stamp);
    end if;
  end if;
  return new;
end;
$$;
create trigger notify_caregiver_stages after update of application_submitted_at, status on public.caregivers
  for each row execute function private.notify_caregiver_stages();

-- A rejected document, with the coordinator's note (written for the caregiver).
create or replace function private.notify_documents()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'document_rejected',
      jsonb_build_object('doc_type', new.type::text, 'note', new.review_note),
      'document_rejected:' || new.id || ':' || extract(epoch from now())::bigint);
  end if;
  return new;
end;
$$;
create trigger notify_documents after update of status on public.caregiver_documents
  for each row execute function private.notify_documents();

-- A decision on a service added after approval (decisions during the application come with approval).
create or replace function private.notify_services()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  cg public.caregivers;
begin
  if new.status = old.status or new.status = 'pending' then
    return new;
  end if;
  select * into cg from public.caregivers where id = new.caregiver_id;
  if cg.status = 'approved' then
    perform private.enqueue(cg.profile_id, 'service_decision',
      jsonb_build_object('service', (select s.name from public.services s where s.code = new.service_code),
                         'approved', new.status = 'approved'),
      'service_decision:' || new.id || ':' || new.status, array['email']);
  end if;
  return new;
end;
$$;
create trigger notify_services after update of status on public.caregiver_services
  for each row execute function private.notify_services();

-- A reliability strike (the caregiver can already read their strikes and the reason).
create or replace function private.notify_strikes()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.enqueue(private.caregiver_profile(new.caregiver_id), 'strike_recorded',
    jsonb_build_object('reason', new.reason) || coalesce(private.booking_payload(new.booking_id), '{}'::jsonb),
    'strike_recorded:' || new.id, array['email']);
  return new;
end;
$$;
create trigger notify_strikes after insert on public.caregiver_strikes
  for each row execute function private.notify_strikes();

-- Bookings: the caregiver replaced, and the review request once care is complete.
create or replace function private.notify_booking_changes()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
begin
  if new.caregiver_id is distinct from old.caregiver_id and old.caregiver_id is not null and new.status <> 'cancelled' then
    pl := private.booking_payload(new.id);
    perform private.enqueue(new.family_profile_id, 'caregiver_replaced_family', pl,
      'caregiver_replaced:' || new.id || ':' || new.caregiver_id);
    perform private.enqueue(private.caregiver_profile(old.caregiver_id), 'booking_reassigned_caregiver', pl,
      'booking_reassigned:' || new.id || ':' || old.caregiver_id);
  end if;
  if new.status = 'completed' and old.status is distinct from 'completed'
     and not exists (select 1 from public.reviews r where r.booking_id = new.id) then
    perform private.enqueue(new.family_profile_id, 'review_request', private.booking_payload(new.id),
      'review_request:' || new.id, array['email']);
  end if;
  return new;
end;
$$;
create trigger notify_booking_changes after update of caregiver_id, status on public.bookings
  for each row execute function private.notify_booking_changes();

-- A new care request: the family knows it arrived; coordinators know there is one to match.
create or replace function private.notify_new_request()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
begin
  select jsonb_build_object('request_id', new.id, 'service', s.name, 'recipient', split_part(trim(cr.name), ' ', 1),
                            'start_at', new.start_at, 'area', a.name)
  into pl
  from public.services s, public.care_recipients cr
  left join public.service_areas a on a.id = cr.area_id
  where s.code = new.service_code and cr.id = new.care_recipient_id;
  perform private.enqueue(new.family_profile_id, 'request_received', pl, 'request_received:' || new.id, array['email']);
  perform private.enqueue_staff('request_new_staff', pl, 'request_new:' || new.id);
  return new;
end;
$$;
create trigger notify_new_request after insert on public.booking_requests
  for each row execute function private.notify_new_request();

-- Care circle replies: the family hears when someone joins, declines or leaves.
create or replace function private.notify_care_circle_replies()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  pl jsonb;
begin
  if new.contact_profile_id is null then
    return new;
  end if;
  select jsonb_build_object('member', trim(p.full_name), 'recipient', split_part(trim(cr.name), ' ', 1),
                            'recipient_id', cr.id, 'was_member', old.accepted_at is not null)
  into pl
  from public.profiles p, public.care_recipients cr
  where p.id = new.contact_profile_id and cr.id = new.care_recipient_id;
  if new.accepted_at is not null and old.accepted_at is null and new.revoked_at is null then
    perform private.enqueue(new.family_profile_id, 'care_circle_joined', pl,
      'care_circle_joined:' || new.id || ':' || extract(epoch from new.accepted_at)::bigint, array['email']);
  elsif new.revoked_at is not null and old.revoked_at is null and private.current_profile_id() = new.contact_profile_id then
    -- Only when the member left themselves; the family knows when they removed someone.
    perform private.enqueue(new.family_profile_id, 'care_circle_left', pl,
      'care_circle_left:' || new.id || ':' || extract(epoch from new.revoked_at)::bigint, array['email']);
  end if;
  return new;
end;
$$;
create trigger notify_care_circle_replies after update of accepted_at, revoked_at on public.authorised_contacts
  for each row execute function private.notify_care_circle_replies();

-- Payment problems flagged for the money page.
create or replace function private.notify_payment_flags()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.enqueue_staff('payment_flag_staff',
    jsonb_build_object('kind', new.kind, 'reference', coalesce(new.paystack_reference, ''), 'booking_id', new.booking_id),
    'payment_flag:' || new.id);
  return new;
end;
$$;
create trigger notify_payment_flags after insert on public.reconciliation_flags
  for each row execute function private.notify_payment_flags();

-- Daily notices (called by the daily job): documents expiring within 30 days, and applications
-- started at least 2 days ago and not sent (one reminder each).
create or replace function public.enqueue_daily_notices()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select d.id, d.type, d.expires_on, c.profile_id
    from public.caregiver_documents d
    join public.caregivers c on c.id = d.caregiver_id
    where d.status = 'verified' and d.expires_on is not null
      and d.expires_on between current_date and current_date + 30
      and c.status in ('approved', 'interview', 'checks')
  loop
    perform private.enqueue(r.profile_id, 'document_expiring',
      jsonb_build_object('doc_type', r.type::text, 'expires_on', r.expires_on),
      'document_expiring:' || r.id || ':' || r.expires_on, array['email']);
    n := n + 1;
  end loop;

  for r in
    select c.id, c.profile_id
    from public.caregivers c
    where c.application_submitted_at is null
      and c.created_at < now() - interval '2 days' and c.created_at > now() - interval '30 days'
  loop
    perform private.enqueue(r.profile_id, 'application_reminder', '{}'::jsonb, 'application_reminder:' || r.id, array['email']);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.enqueue_daily_notices() from public, anon, authenticated;
grant execute on function public.enqueue_daily_notices() to service_role;
