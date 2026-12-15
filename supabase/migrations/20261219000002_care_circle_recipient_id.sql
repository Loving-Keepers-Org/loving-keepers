-- Care circle members who may request care need the recipient's id to send a request for them.
-- The id alone reveals nothing: the recipient's record stays unreadable to them.
drop function public.my_care_circles();

create function public.my_care_circles()
returns table (
  id uuid, care_recipient_id uuid, recipient_name text, family_name text, can_manage_bookings boolean,
  accepted_at timestamptz, invited_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select a.id, r.id, r.name, f.full_name, a.can_manage_bookings, a.accepted_at, a.created_at
  from public.authorised_contacts a
  join public.care_recipients r on r.id = a.care_recipient_id and r.archived_at is null
  join public.profiles f on f.id = a.family_profile_id
  where a.contact_profile_id = private.current_profile_id() and a.revoked_at is null
  order by a.created_at;
$$;

revoke execute on function public.my_care_circles() from public, anon;
grant execute on function public.my_care_circles() to authenticated;
