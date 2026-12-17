-- Restore the table privileges the app relies on.
--
-- This project's default privileges were changed (Supabase's "don't expose new tables to the Data API"
-- setting), so every table our migrations created gave signed-in users (authenticated) and the server
-- (service_role) no select, insert, update or delete, and the server no execute on most functions.
-- Every migration here was written for Supabase's usual defaults: the API roles get table privileges,
-- and row level security on each table decides what each person can see and change.
--
-- This puts that state back, then re-applies every limit earlier migrations set on purpose.
-- anon is left exactly as it is (read-only on services, packages, service_areas and settings).

-- Refuse to grant anything if a table has no row level security.
do $$
declare
  unprotected text;
begin
  select string_agg(c.relname, ', ') into unprotected
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if unprotected is not null then
    raise exception 'Row level security is off on: %. Turn it on before granting table access.', unprotected;
  end if;
end $$;

-- Server (service role): full table access and every function, as on a standard project.
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;

-- Signed-in users: table access; row level security decides which rows.
grant select, insert, update, delete on all tables in schema public to authenticated;

-- The deliberate limits from earlier migrations.
revoke insert, update, delete on public.audit_log from authenticated;               -- 20261213000003_rls
revoke all on public.paystack_events from authenticated;                             -- 20261213000003_rls
revoke insert, update, delete on public.caregiver_status_events from authenticated;  -- 20261217000001_caregiver_pipeline
revoke insert, update, delete on public.id_verifications from authenticated;         -- 20261228000001_id_verification
revoke all on public.didit_events from authenticated;                                -- 20261228000001_id_verification

-- Tables and functions that later migrations create get the same defaults, so they need not repeat
-- these grants. Functions are not granted to authenticated by default: each migration grants the
-- ones users may call, as before.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;
