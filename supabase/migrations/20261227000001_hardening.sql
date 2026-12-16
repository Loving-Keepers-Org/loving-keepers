-- Build step 13: rate limits for sign-in, sign-up, password reset and one-time codes, and the admin
-- tools for data requests under the Nigeria Data Protection Act (export a person's data, or remove it).

-- ---------------------------------------------------------------------------
-- Rate limits
-- ---------------------------------------------------------------------------
-- Fixed windows per (bucket, key). Keys are SHA-256 hashes made by the server (of an IP address or an
-- email), so no address is stored. Only the server (service role) can count; callers cannot touch
-- anyone else's counter.
create table private.rate_hits (
  bucket text not null,
  key_hash text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, key_hash, window_start)
);

create or replace function public.rate_limit_hit(p_bucket text, p_key_hash text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer
set search_path = ''
as $$
declare
  win timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or length(p_key_hash) < 16 then
    raise exception 'Bad rate limit' using errcode = '22023';
  end if;
  insert into private.rate_hits as r (bucket, key_hash, window_start, hits)
  values (p_bucket, p_key_hash, win, 1)
  on conflict (bucket, key_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  allowed := n <= p_limit;
  retry_after_seconds := case when allowed then 0 else ceil(extract(epoch from (win + make_interval(secs => p_window_seconds) - now())))::integer end;
  return next;
end;
$$;

create or replace function public.purge_rate_hits()
returns integer
language sql security definer
set search_path = ''
as $$
  with gone as (delete from private.rate_hits where window_start < now() - interval '2 days' returning 1)
  select count(*)::integer from gone;
$$;

revoke execute on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.purge_rate_hits() from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;
grant execute on function public.purge_rate_hits() to service_role;

-- ---------------------------------------------------------------------------
-- Data requests
-- ---------------------------------------------------------------------------
create or replace function private.require_admin()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can do this' using errcode = '42501';
  end if;
end;
$$;

-- Everything held about one person, as JSON, for a copy-of-my-data request. The export itself is logged.
create or replace function public.export_person(p_profile_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.profiles;
  cg_id uuid;
  out jsonb;
begin
  perform private.require_admin();
  select * into p from public.profiles where id = p_profile_id;
  if p.id is null then
    raise exception 'Person not found' using errcode = 'P0002';
  end if;
  select id into cg_id from public.caregivers where profile_id = p.id;

  out := jsonb_build_object(
    'exported_at', now(),
    'profile', to_jsonb(p) - 'user_id',
    'consents', coalesce((select jsonb_agg(to_jsonb(c) order by c.given_at) from public.consents c where c.profile_id = p.id), '[]'),
    'care_recipients', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('support_passport', (select to_jsonb(sp) from public.support_passports sp where sp.care_recipient_id = r.id)))
                                 from public.care_recipients r where r.family_profile_id = p.id), '[]'),
    'authorised_contacts', coalesce((select jsonb_agg(to_jsonb(a)) from public.authorised_contacts a where a.family_profile_id = p.id or a.contact_profile_id = p.id), '[]'),
    'booking_requests', coalesce((select jsonb_agg(to_jsonb(br) order by br.created_at) from public.booking_requests br where br.family_profile_id = p.id), '[]'),
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) order by b.start_at) from public.bookings b where b.family_profile_id = p.id or b.caregiver_id = cg_id), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(pm) - 'raw_event' order by pm.created_at) from public.payments pm where pm.payer_profile_id = p.id), '[]'),
    'refunds', coalesce((select jsonb_agg(to_jsonb(rf)) from public.refunds rf join public.payments pm on pm.id = rf.payment_id where pm.payer_profile_id = p.id), '[]'),
    'issues', coalesce((select jsonb_agg(to_jsonb(i) - 'notes' order by i.created_at) from public.issues i where i.raised_by = p.id), '[]'),
    'reviews', coalesce((select jsonb_agg(to_jsonb(rv)) from public.reviews rv where rv.family_profile_id = p.id or rv.caregiver_id = cg_id), '[]'),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('template', n.template, 'channel', n.channel, 'to', n.to_address, 'status', n.status, 'sent_at', n.sent_at) order by n.created_at)
                               from public.notifications n where n.profile_id = p.id), '[]')
  );
  if cg_id is not null then
    out := out || jsonb_build_object('caregiver', jsonb_build_object(
      'application', (select to_jsonb(c) from public.caregivers c where c.id = cg_id),
      'services', coalesce((select jsonb_agg(to_jsonb(s)) from public.caregiver_services s where s.caregiver_id = cg_id), '[]'),
      'documents', coalesce((select jsonb_agg(to_jsonb(d) - 'storage_path') from public.caregiver_documents d where d.caregiver_id = cg_id), '[]'),
      'references', coalesce((select jsonb_agg(to_jsonb(r) - 'notes') from public.caregiver_references r where r.caregiver_id = cg_id), '[]'),
      'availability', coalesce((select jsonb_agg(to_jsonb(a)) from public.availability a where a.caregiver_id = cg_id), '[]'),
      'strikes', coalesce((select jsonb_agg(to_jsonb(s)) from public.caregiver_strikes s where s.caregiver_id = cg_id), '[]'),
      'offers', coalesce((select jsonb_agg(to_jsonb(o)) from public.offers o where o.caregiver_id = cg_id), '[]'),
      'visits', coalesce((select jsonb_agg(to_jsonb(v)) from public.visits v join public.bookings b on b.id = v.booking_id where b.caregiver_id = cg_id), '[]'),
      'payouts', coalesce((select jsonb_agg(to_jsonb(po)) from public.payouts po where po.caregiver_id = cg_id), '[]')
    ));
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (private.current_profile_id(), 'export', 'profiles', p.id, null, jsonb_build_object('reason', 'data request'));
  return out;
end;
$$;

-- Removes a person's details on request. Booking and payment records stay for 6 years (tax), with the
-- name and contact details removed. Returns the files the server must delete from storage and the
-- sign-in account to close. Refused while they have care booked or money owed.
create or replace function public.anonymise_person(p_profile_id uuid, p_reason text)
returns table (user_id uuid, bucket text, storage_path text)
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.profiles;
  cg_id uuid;
begin
  perform private.require_admin();
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Write the reason, for example the date of the request' using errcode = 'P0001', hint = 'reason';
  end if;
  select * into p from public.profiles where id = p_profile_id for update;
  if p.id is null then
    raise exception 'Person not found' using errcode = 'P0002';
  end if;
  if p.id = private.current_profile_id() then
    raise exception 'You cannot remove your own account here' using errcode = 'P0001';
  end if;
  if p.status = 'deleted' then
    raise exception 'This person''s details were already removed' using errcode = 'P0001';
  end if;
  select id into cg_id from public.caregivers where profile_id = p.id;

  if exists (select 1 from public.bookings b
             where (b.family_profile_id = p.id or b.caregiver_id = cg_id)
               and (b.status in ('awaiting_payment', 'confirmed', 'in_progress', 'review_window', 'issue_raised'))) then
    raise exception 'This person has bookings that are not finished. Cancel or complete them first' using errcode = 'P0001';
  end if;
  if cg_id is not null and exists (select 1 from public.payouts po where po.caregiver_id = cg_id and po.status in ('pending', 'eligible', 'on_hold', 'failed')) then
    raise exception 'This caregiver still has pay to settle. Release or close it first' using errcode = 'P0001';
  end if;

  -- Files to delete (returned before the paths are cleared).
  user_id := p.user_id;
  for bucket, storage_path in
    select 'caregiver-documents', d.storage_path from public.caregiver_documents d where d.caregiver_id = cg_id
    union all
    select 'caregiver-photos', c.photo_path from public.caregivers c where c.id = cg_id and c.photo_path is not null
  loop
    return next;
  end loop;
  bucket := null;
  storage_path := null;
  return next; -- always one row, so the caller gets user_id

  -- Family side
  delete from public.support_passports sp using public.care_recipients r where sp.care_recipient_id = r.id and r.family_profile_id = p.id;
  update public.care_recipients
  set name = 'Removed', address = '', health_notes = '', mobility_notes = '', routines = '', languages = '{}',
      emergency_contact_name = '', emergency_contact_phone = '', lat = null, lng = null, archived_at = coalesce(archived_at, now())
  where family_profile_id = p.id;
  delete from public.authorised_contacts where family_profile_id = p.id or contact_profile_id = p.id;
  update public.booking_requests set notes = '', duties = '' where family_profile_id = p.id;
  update public.reviews set comment = '' where family_profile_id = p.id;

  -- Caregiver side
  if cg_id is not null then
    delete from public.caregiver_documents where caregiver_id = cg_id;
    delete from public.caregiver_references where caregiver_id = cg_id;
    delete from public.availability where caregiver_id = cg_id;
    delete from public.availability_blocks where caregiver_id = cg_id;
    update public.caregivers
    set bio = '', date_of_birth = null, photo_path = null, home_lat = null, home_lng = null, bank_name = null, account_last4 = null,
        languages = '{}', status = case when status in ('approved', 'suspended') then 'suspended'::public.caregiver_status else 'rejected'::public.caregiver_status end
    where id = cg_id;
  end if;

  delete from public.notifications where profile_id = p.id;
  update public.profiles set full_name = 'Removed account', email = null, phone = null, phone_verified = false, status = 'deleted' where id = p.id;

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (private.current_profile_id(), 'anonymise', 'profiles', p.id, null, jsonb_build_object('reason', left(trim(p_reason), 500)));
end;
$$;

revoke execute on function public.export_person(uuid) from public, anon;
revoke execute on function public.anonymise_person(uuid, text) from public, anon;
grant execute on function public.export_person(uuid) to authenticated;
grant execute on function public.anonymise_person(uuid, text) to authenticated;
