-- Keep profiles in step with Supabase Auth.
-- Phone verification happens in Supabase Auth (one-time SMS code). When it succeeds, auth.users gets
-- phone and phone_confirmed_at; this copies them to the profile. The browser can never set
-- profiles.phone_verified itself (see private.guard_profiles).

create or replace function private.sync_profile_from_auth()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles p
     set phone = case when new.phone is not null and new.phone <> '' then '+' || ltrim(new.phone, '+') else p.phone end,
         phone_verified = (new.phone_confirmed_at is not null and new.phone is not null and new.phone <> ''),
         email = coalesce(new.email, p.email)
   where p.user_id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of phone, phone_confirmed_at, email on auth.users
  for each row
  when (
    old.phone is distinct from new.phone
    or old.phone_confirmed_at is distinct from new.phone_confirmed_at
    or old.email is distinct from new.email
  )
  execute function private.sync_profile_from_auth();

-- Used by the sign-in flow to decide where to send someone (own row only, through RLS).
comment on column public.profiles.phone_verified is
  'Set only by private.sync_profile_from_auth when Supabase Auth confirms a phone code.';
