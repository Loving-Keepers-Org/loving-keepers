-- NIN check through Didit.
-- An applicant starts a Didit session from their dashboard and enters their NIN on Didit's page.
-- Didit checks it against NIMC and reports the result in a signed webhook. A final result is written
-- as an "id" check, so it counts towards the checklist like a check a coordinator records.
-- The NIN never reaches this database: Didit's decision payload is read for its status and not stored.

-- One row per Didit session. Caregivers read their own (to see where they are); only the server writes.
create table public.id_verifications (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  provider text not null default 'didit',
  session_id text not null unique,
  url text not null,
  status text not null default 'Not Started', -- Didit's session status, exactly as it sends it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.id_verifications (caregiver_id, created_at);
create trigger set_updated_at before update on public.id_verifications
  for each row execute function private.set_updated_at();
alter table public.id_verifications enable row level security;
revoke insert, update, delete, truncate on public.id_verifications from authenticated, anon;
create policy "caregiver reads own id verifications" on public.id_verifications
  for select to authenticated using (caregiver_id = (select private.current_caregiver_id()));
create policy "staff read id verifications" on public.id_verifications
  for select to authenticated using ((select private.is_staff()));

-- Webhook deliveries already handled (Didit retries and resends keep the same event_id).
-- No payload column on purpose: the decision holds the NIN.
create table public.didit_events (
  event_id text primary key,
  webhook_type text not null,
  session_id text,
  status text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.didit_events
  for each row execute function private.set_updated_at();
-- RLS on, no policies: only the service role touches it.
alter table public.didit_events enable row level security;
revoke all on public.didit_events from authenticated, anon;

-- Applies one session status from a verified webhook. Locks the session row, so parallel deliveries
-- write at most one check per status change.
create or replace function public.record_didit_status(p_session_id text, p_status text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.id_verifications;
  v_result public.check_result;
begin
  select * into v from public.id_verifications where session_id = p_session_id for update;
  if v.id is null then
    return; -- a session not started from the app, such as a test run from the Didit console
  end if;
  if v.status = p_status then
    return;
  end if;
  -- A progress event that arrives late never undoes a decision.
  if v.status in ('Approved', 'Declined', 'In Review') and p_status in ('Not Started', 'In Progress') then
    return;
  end if;

  update public.id_verifications set status = p_status where id = v.id;

  v_result := case p_status
    when 'Approved' then 'passed'
    when 'Declined' then 'failed'
    when 'In Review' then 'pending'
  end::public.check_result;
  if v_result is null then
    return;
  end if;

  insert into public.caregiver_checks (caregiver_id, check_type, result, provider_ref, checked_at, notes)
  values (
    v.caregiver_id,
    'id',
    v_result,
    'didit:' || p_session_id,
    case when v_result = 'pending' then null else now() end,
    case p_status
      when 'Approved' then 'Didit: the NIN matched the NIMC record. This does not show the applicant is that person: compare their face with their ID at the interview.'
      when 'Declined' then 'Didit: the NIN could not be matched with the NIMC record. Open the session in the Didit console for the reason.'
      else 'Didit sent this for manual review. Decide it in the Didit console and the result will appear here.'
    end
  );
end;
$$;

revoke execute on function public.record_didit_status(text, text) from public, anon, authenticated;
grant execute on function public.record_didit_status(text, text) to service_role;
