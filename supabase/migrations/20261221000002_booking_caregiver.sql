-- What a family sees about the caregiver on a booking: first name and photo while it waits for
-- payment; full name and phone once it is paid (PRD: no phone or surname until confirmed).
create or replace function public.booking_caregiver(p_booking_id uuid)
returns table (first_name text, full_name text, phone text, photo_path text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  paid boolean;
begin
  select * into bk from public.bookings where id = p_booking_id;
  if bk.id is null
     or not (bk.family_profile_id = private.current_profile_id() or private.contact_can_manage(bk.care_recipient_id)
             or private.is_staff()) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  paid := bk.status in ('confirmed', 'in_progress', 'review_window', 'issue_raised', 'completed')
    or exists (select 1 from public.payments p where p.booking_id = bk.id and p.confirms_booking);
  return query
    select split_part(trim(p.full_name), ' ', 1),
           case when paid then p.full_name end,
           case when paid and bk.status <> 'cancelled' then p.phone end,
           c.photo_path
    from public.caregivers c join public.profiles p on p.id = c.profile_id
    where c.id = bk.caregiver_id;
end;
$$;
revoke execute on function public.booking_caregiver(uuid) from public, anon;
grant execute on function public.booking_caregiver(uuid) to authenticated;

-- The chosen caregiver's photo stays visible on the booking (the shortlist rule already covers it
-- while the shortlist exists; this keeps it for the booking itself).
create or replace function private.can_see_caregiver_photo(p_folder text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shortlists s
    join public.booking_requests r on r.id = s.request_id
    where s.caregiver_id::text = p_folder and s.sent_to_family_at is not null
      and (r.family_profile_id = private.current_profile_id() or private.contact_can_manage(r.care_recipient_id))
  ) or exists (
    select 1 from public.bookings b
    where b.caregiver_id::text = p_folder
      and (b.family_profile_id = private.current_profile_id() or private.contact_can_manage(b.care_recipient_id))
  );
$$;
