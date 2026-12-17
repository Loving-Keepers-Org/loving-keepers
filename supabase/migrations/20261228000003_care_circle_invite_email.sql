-- Care circle invitation email.
-- When a family adds someone to a care circle (invite_care_contact), queue an email telling them,
-- whether or not they have an account yet. Also when a removed person is invited again.
-- Email only: someone who has no account cannot be linked by phone, so a text would not help them join.

create or replace function private.queue_care_circle_invite()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  inviter public.profiles;
  member public.profiles;
  recipient_first text;
  addr text;
begin
  -- New invitations, and a removed person invited again; never other changes.
  if tg_op = 'UPDATE' and not (old.revoked_at is not null and new.revoked_at is null) then
    return new;
  end if;
  if new.revoked_at is not null or new.accepted_at is not null then
    return new;
  end if;

  if new.contact_profile_id is not null then
    select * into member from public.profiles where id = new.contact_profile_id;
    if member.status is distinct from 'active' then
      return new;
    end if;
  end if;
  addr := coalesce(nullif(trim(new.invite_email), ''), nullif(trim(member.email), ''));
  if addr is null then
    return new;
  end if;

  select * into inviter from public.profiles where id = new.family_profile_id;
  select split_part(trim(cr.name), ' ', 1) into recipient_first from public.care_recipients cr where cr.id = new.care_recipient_id;

  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  values (
    new.contact_profile_id,
    'email',
    'care_circle_invite',
    jsonb_build_object(
      'inviter', trim(coalesce(inviter.full_name, '')),
      'recipient', recipient_first,
      'can_manage', new.can_manage_bookings,
      'has_account', new.contact_profile_id is not null,
      'invite_email', addr,
      'to_first', split_part(trim(coalesce(member.full_name, '')), ' ', 1)
    ),
    addr,
    -- One per invitation: a fresh invitation after removal has a new updated_at.
    'care_circle_invite:' || new.id || ':' || floor(extract(epoch from new.updated_at))::bigint || ':email'
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return new;
end;
$$;

create trigger care_circle_invite
  after insert or update of revoked_at on public.authorised_contacts
  for each row execute function private.queue_care_circle_invite();
