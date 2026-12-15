-- Caregiver pipeline (build step 4): Applied -> Checks -> Interview -> Approved / Suspended / Rejected.
-- Stage moves go through public.move_caregiver_stage, which only staff can call, which only allows
-- the moves below, and which refuses a move until that stage's checklist is complete.

-- History of every stage move, with who made it and why. Staff only.
create table public.caregiver_status_events (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  from_status public.caregiver_status not null,
  to_status public.caregiver_status not null,
  note text not null default '',
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.caregiver_status_events (caregiver_id, created_at);
create trigger set_updated_at before update on public.caregiver_status_events
  for each row execute function private.set_updated_at();
alter table public.caregiver_status_events enable row level security;
revoke insert, update, delete, truncate on public.caregiver_status_events from authenticated;
create policy "staff read stage history" on public.caregiver_status_events
  for select to authenticated using ((select private.is_staff()));

-- ---------------------------------------------------------------------------
-- Reviewer stamps: who decided and when come from the session and the clock, never the form.
-- ---------------------------------------------------------------------------
create or replace function private.stamp_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() then
    new.checked_by := private.current_profile_id();
    new.checked_at := case when new.result = 'pending' then null else clock_timestamp() end;
  end if;
  return new;
end;
$$;
create trigger stamp_check before insert or update on public.caregiver_checks
  for each row execute function private.stamp_check();

create or replace function private.stamp_service_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    if new.status = 'pending' then
      new.approved_by := null;
      new.approved_at := null;
    else
      new.approved_by := private.current_profile_id();
      new.approved_at := now();
    end if;
  end if;
  return new;
end;
$$;
create trigger stamp_service_decision before insert or update on public.caregiver_services
  for each row execute function private.stamp_service_decision();

create or replace function private.stamp_document_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_end_user_request() and tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.reviewed_by := private.current_profile_id();
  end if;
  return new;
end;
$$;
create trigger stamp_document_review before update on public.caregiver_documents
  for each row execute function private.stamp_document_review();

-- ---------------------------------------------------------------------------
-- Checklist
-- ---------------------------------------------------------------------------
-- Latest recorded result for one kind of check.
create or replace function private.latest_check_passed(p_caregiver_id uuid, p_type public.check_type)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((
    select c.result = 'passed' from public.caregiver_checks c
    where c.caregiver_id = p_caregiver_id and c.check_type = p_type
    order by c.checked_at desc nulls last, c.created_at desc
    limit 1
  ), false);
$$;

-- Each checklist item, the stage that needs it, and whether it is done. Staff only.
--   "checks" items must be done to move Checks -> Interview.
--   "interview" items (and all "checks" items) must be done to approve.
create or replace function public.caregiver_checklist(p_caregiver_id uuid)
returns table (stage public.caregiver_status, item text, done boolean)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  return query
  select 'checks'::public.caregiver_status, 'id_document_verified', exists (
      select 1 from public.caregiver_documents d
      where d.caregiver_id = p_caregiver_id and d.type = 'id' and d.status = 'verified')
  union all select 'checks', 'id_check', private.latest_check_passed(p_caregiver_id, 'id')
  union all select 'checks', 'address_check', private.latest_check_passed(p_caregiver_id, 'address')
  union all select 'checks', 'reference_check', private.latest_check_passed(p_caregiver_id, 'reference')
  union all select 'interview', 'interview', private.latest_check_passed(p_caregiver_id, 'interview')
  union all select 'interview', 'practical', private.latest_check_passed(p_caregiver_id, 'practical')
  union all select 'interview', 'service_approved', exists (
      select 1 from public.caregiver_services s
      where s.caregiver_id = p_caregiver_id and s.status = 'approved');
end;
$$;

-- ---------------------------------------------------------------------------
-- Stage moves
-- ---------------------------------------------------------------------------
create or replace function public.move_caregiver_stage(
  p_caregiver_id uuid,
  p_to public.caregiver_status,
  p_note text default ''
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  cg public.caregivers;
  allowed public.caregiver_status[];
  needs public.caregiver_status[];
  not_done text[];
begin
  if not private.is_staff() then
    raise exception 'Only coordinators and admins can move applicants' using errcode = '42501';
  end if;

  select * into cg from public.caregivers where id = p_caregiver_id for update;
  if cg.id is null then
    raise exception 'Caregiver not found' using errcode = 'P0002';
  end if;
  if cg.application_submitted_at is null then
    raise exception 'This application has not been sent yet' using errcode = 'P0001';
  end if;

  allowed := case cg.status
    when 'applied'   then array['checks', 'rejected']
    when 'checks'    then array['interview', 'applied', 'rejected']
    when 'interview' then array['approved', 'checks', 'rejected']
    when 'approved'  then array['suspended']
    when 'suspended' then array['approved', 'rejected']
    else array[]::text[]
  end::public.caregiver_status[];
  if not p_to = any (allowed) then
    raise exception 'An applicant cannot move from % to %', cg.status, p_to using errcode = 'P0001';
  end if;

  if p_to in ('rejected', 'suspended') and coalesce(trim(p_note), '') = '' then
    raise exception 'Give a reason' using errcode = 'P0001', hint = 'note';
  end if;

  needs := case
    when p_to = 'interview' then array['checks']
    when p_to = 'approved'  then array['checks', 'interview']
    else array[]::text[]
  end::public.caregiver_status[];
  select array_agg(c.item) into not_done
  from public.caregiver_checklist(p_caregiver_id) c
  where c.stage = any (needs) and not c.done;
  if cardinality(not_done) > 0 then
    raise exception 'Finish the checklist first: %', array_to_string(not_done, ', ')
      using errcode = 'P0001', hint = 'checklist';
  end if;

  update public.caregivers set status = p_to where id = cg.id;
  insert into public.caregiver_status_events (caregiver_id, from_status, to_status, note, actor_id)
  values (cg.id, cg.status, p_to, coalesce(trim(p_note), ''), private.current_profile_id());
end;
$$;

revoke execute on function public.caregiver_checklist(uuid) from public, anon;
revoke execute on function public.move_caregiver_stage(uuid, public.caregiver_status, text) from public, anon;
grant execute on function public.caregiver_checklist(uuid) to authenticated;
grant execute on function public.move_caregiver_stage(uuid, public.caregiver_status, text) to authenticated;
grant execute on function private.latest_check_passed(uuid, public.check_type) to authenticated, service_role;
