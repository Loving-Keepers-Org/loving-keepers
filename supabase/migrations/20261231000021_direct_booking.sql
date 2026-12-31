-- Families book everyday care directly (decided 31 December 2026).
--
-- When a request does not need review and is not from a custom quote, the database puts the best
-- matches on its shortlist as it is created, already sent to the family, and the request moves to
-- 'shortlisted'. The family then chooses and pays through the existing choose_caregiver, and the
-- caregiver answers the offer in the app. Sensitive services, care packages (all marked needs_review),
-- custom quotes and requests nobody matches stay with the team as before.
--
-- Setting direct_match_count: how many caregivers the family sees; 0 turns direct booking off.

insert into public.settings (key, value, is_public, description) values
  ('direct_match_count', '5', false,
   'Caregivers shown to a family who books everyday care directly. 0 sends every request to the team instead.')
on conflict (key) do nothing;

create or replace function private.auto_shortlist()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer := coalesce(private.setting_num('direct_match_count'), 5)::integer;
begin
  if new.status <> 'requested' or new.needs_review or new.quote_id is not null or n <= 0 then
    return new;
  end if;
  insert into public.shortlists (request_id, caregiver_id, score, reasons, sent_to_family_at)
  select new.id, m.caregiver_id, m.score, m.reasons, now()
  from private.match_rows(new.id) m
  order by m.score desc, m.distance_km asc
  limit n;
  if found then
    update public.booking_requests set status = 'shortlisted' where id = new.id;
  end if;
  return new;
end;
$$;

-- Fires before notify_new_request (triggers of the same kind run in name order).
create trigger auto_shortlist after insert on public.booking_requests
  for each row execute function private.auto_shortlist();

-- Shortlisting starts the team's review, but not for the automatic shortlist (sent on insert).
create or replace function private.shortlists_start_review()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.sent_to_family_at is null then
    perform private.start_review(new.request_id);
  end if;
  return new;
end;
$$;

-- A family whose request was shortlisted straight away gets shortlist_ready (from notify_requests)
-- rather than "we have your request"; the team is told about every request as before.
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
  if (select r.status from public.booking_requests r where r.id = new.id) = 'requested' then
    perform private.enqueue(new.family_profile_id, 'request_received', pl, 'request_received:' || new.id, array['email']);
  end if;
  perform private.enqueue_staff('request_new_staff', pl, 'request_new:' || new.id);
  return new;
end;
$$;

revoke execute on function private.auto_shortlist() from public, anon, authenticated;
