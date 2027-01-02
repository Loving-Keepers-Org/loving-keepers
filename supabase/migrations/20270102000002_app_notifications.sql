-- In-app notifications: the bell in the customer, caregiver and admin areas.
--
-- Every message queued for someone with an account (public.notifications, one row per channel)
-- also appears once in their bell. A trigger does this, so every existing sender, in the
-- database or in the app, is covered without changing it. The words come from the same
-- templates as the email (src/lib/notify/in-app.ts). People can only read their own and mark
-- them read; nothing else about a row can be changed by them.

begin;

create table public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  template text not null,
  payload jsonb not null default '{}',
  dedupe_key text not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.app_notifications is 'The in-app notification feed (the bell). One row per message, whatever channels it was sent on.';
create index app_notifications_feed on public.app_notifications (profile_id, created_at desc);
create index app_notifications_unread on public.app_notifications (profile_id) where read_at is null;

alter table public.app_notifications enable row level security;
create policy "people read their own notifications" on public.app_notifications
  for select to authenticated using (profile_id = (select private.current_profile_id()));
create policy "people mark their own notifications read" on public.app_notifications
  for update to authenticated using (profile_id = (select private.current_profile_id())) with check (profile_id = (select private.current_profile_id()));
-- Supabase grants everything by default; take it back and give only reading and read_at.
revoke all on public.app_notifications from anon, authenticated;
grant select on public.app_notifications to authenticated;
grant update (read_at) on public.app_notifications to authenticated;

-- One feed row per message: the email and text of the same message share a key once the
-- channel is taken off the end. The person's id goes in front, so one person's row can never
-- stop another's.
create or replace function private.feed_notification()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.app_notifications (profile_id, template, payload, dedupe_key, created_at)
  values (new.profile_id, new.template, new.payload,
          new.profile_id || ':' || coalesce(regexp_replace(new.dedupe_key, ':(email|sms|whatsapp)$', ''), new.id::text), new.created_at)
  on conflict (dedupe_key) do nothing;
  return new;
end;
$$;
create trigger feed_notification after insert on public.notifications
  for each row when (new.profile_id is not null) execute function private.feed_notification();

-- The last 30 days, so the bell isn't empty on day one. Already read: these were sent by email.
insert into public.app_notifications (profile_id, template, payload, dedupe_key, created_at, read_at)
select distinct on (k) n.profile_id, n.template, n.payload, k, n.created_at, now()
from (
  select n.*, n.profile_id || ':' || coalesce(regexp_replace(n.dedupe_key, ':(email|sms|whatsapp)$', ''), n.id::text) as k
  from public.notifications n
  where n.profile_id is not null and n.created_at > now() - interval '30 days'
) n
order by k, n.created_at
on conflict (dedupe_key) do nothing;

commit;
