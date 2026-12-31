-- One staff role: admin. The business decided on 31 December 2026 that every staff member is an
-- admin, so there is no separate coordinator role. Nobody held it (checked before this ran). The
-- enum value stays, since Postgres cannot drop one cleanly, but no profile can be given it, and
-- staff checks now mean admin (with two-step sign-in, as before).

alter table public.profiles add constraint profiles_no_coordinator_role check (role <> 'coordinator');

create or replace function private.is_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.is_admin();
$$;

-- The Parent Care Plan no longer promises a named coordinator: the team looks after the family.
update public.services
set description = 'Monthly care for a parent in Nigeria while you live abroad, with hospital accompaniment and regular family updates.'
where code = 'parent_care_plan';
