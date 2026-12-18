-- Support chat: the messenger on the public site and in the family and caregiver portals, answered by
-- coordinators and admins in the admin console (/admin/inbox).
--
-- Visitors who are not signed in are known only by a random token their browser keeps; we store its
-- SHA-256 hash, never the token. Everything a visitor sends goes through the app's API with the
-- service role (guests have no database identity). Staff read and reply through row level security.
--
-- New visitor messages email coordinators and admins, and staff replies email the visitor (their
-- account email, or the address a guest gave). Both are limited to one email per conversation each
-- 30 minutes so a quick back-and-forth does not become a stream of emails.

create type public.support_topic as enum ('booking', 'existing_booking', 'applying', 'caregiver', 'other');
create type public.support_sender as enum ('visitor', 'staff', 'system');
create type public.support_status as enum ('open', 'closed');

create table public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  guest_key_hash text check (guest_key_hash ~ '^[0-9a-f]{64}$'),
  guest_name text check (char_length(guest_name) <= 120),
  guest_email text check (char_length(guest_email) <= 200),
  topic public.support_topic not null default 'other',
  status public.support_status not null default 'open',
  owner_id uuid references public.profiles (id) on delete set null,
  started_on text check (char_length(started_on) <= 200),
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  last_sender public.support_sender,
  unread_staff integer not null default 0 check (unread_staff >= 0),
  unread_visitor integer not null default 0 check (unread_visitor >= 0),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_conversations_who check (profile_id is not null or guest_key_hash is not null)
);
create index support_conversations_inbox on public.support_conversations (status, last_message_at desc);
create index support_conversations_profile on public.support_conversations (profile_id, last_message_at desc) where profile_id is not null;
create index support_conversations_guest on public.support_conversations (guest_key_hash, last_message_at desc) where guest_key_hash is not null;
create index support_conversations_owner on public.support_conversations (owner_id) where owner_id is not null;

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations (id) on delete cascade,
  sender public.support_sender not null,
  sender_profile_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index support_messages_conversation on public.support_messages (conversation_id, created_at);

create trigger set_updated_at before update on public.support_conversations
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Closing: who closed it and when
-- ---------------------------------------------------------------------------
create or replace function private.support_conversations_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'closed' and old.status = 'open' then
    new.closed_at := now();
    new.closed_by := private.current_profile_id();
  elsif new.status = 'open' then
    new.closed_at := null;
    new.closed_by := null;
  end if;
  return new;
end;
$$;
create trigger support_conversations_before_update before update on public.support_conversations
  for each row execute function private.support_conversations_before_update();

-- ---------------------------------------------------------------------------
-- Each message moves its conversation along and sends the emails
-- ---------------------------------------------------------------------------
create or replace function private.support_message_after_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  c public.support_conversations;
  name text;
  window_key text := floor(extract(epoch from now()) / 1800)::bigint::text;
  pl jsonb;
begin
  if new.sender = 'system' then
    return new;
  end if;

  update public.support_conversations s set
    last_message_at = new.created_at,
    last_message_preview = left(regexp_replace(btrim(new.body), '\s+', ' ', 'g'), 140),
    last_sender = new.sender,
    unread_staff = case when new.sender = 'visitor' then s.unread_staff + 1 else 0 end,
    unread_visitor = case when new.sender = 'staff' then s.unread_visitor + 1 else s.unread_visitor end,
    status = case when new.sender = 'visitor' then 'open'::public.support_status else s.status end
  where s.id = new.conversation_id
  returning * into c;

  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(c.guest_name), ''), 'A visitor') into name
  from (select 1) x left join public.profiles p on p.id = c.profile_id;

  pl := jsonb_build_object('conversation_id', c.id, 'name', name, 'topic', c.topic, 'preview', left(new.body, 500));

  if new.sender = 'visitor' then
    perform private.enqueue_staff('support_message_staff', pl, 'support_staff:' || c.id || ':' || window_key);
  elsif new.sender = 'staff' then
    if c.profile_id is not null then
      perform private.enqueue(c.profile_id, 'support_reply', pl, 'support_reply:' || c.id || ':' || window_key, array['email']);
    elsif nullif(trim(c.guest_email), '') is not null then
      insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
      values (null, 'email', 'support_reply', pl || jsonb_build_object('to_first', split_part(trim(coalesce(c.guest_name, '')), ' ', 1), 'guest', true),
              trim(c.guest_email), 'support_reply:' || c.id || ':' || window_key || ':guest')
      on conflict (dedupe_key) where dedupe_key is not null do nothing;
    end if;
  end if;
  return new;
end;
$$;
create trigger support_message_after_insert after insert on public.support_messages
  for each row execute function private.support_message_after_insert();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;

-- Signed-in visitors may read their own conversations; staff read and manage all of them.
create policy "own or staff read conversations" on public.support_conversations for select to authenticated
  using (private.is_staff() or profile_id = private.current_profile_id());
create policy "staff update conversations" on public.support_conversations for update to authenticated
  using (private.is_staff()) with check (private.is_staff());

create policy "own or staff read messages" on public.support_messages for select to authenticated
  using (
    private.is_staff()
    or exists (select 1 from public.support_conversations s
               where s.id = conversation_id and s.profile_id = private.current_profile_id())
  );
create policy "staff reply" on public.support_messages for insert to authenticated
  with check (private.is_staff() and sender = 'staff' and sender_profile_id = private.current_profile_id());

-- Visitors write through the app's API (service role) only; staff never delete.
revoke insert, delete on public.support_conversations from authenticated;
revoke update, delete on public.support_messages from authenticated;
revoke all on public.support_conversations, public.support_messages from anon;

comment on table public.support_conversations is
  'Support chat threads from the site messenger (guests by hashed browser token, or signed-in people). Staff answer in /admin/inbox.';
comment on table public.support_messages is 'Messages in a support chat thread.';
