-- Clearer request progress for families and staff: "Under review" once a coordinator starts work
-- on a request, and "More information needed" while a coordinator's question to the family is
-- unanswered. The request status itself is unchanged, so matching and payment work as before.

alter table public.booking_requests
  add column review_started_at timestamptz,
  add column review_started_by uuid references public.profiles (id) on delete set null;

-- Questions from coordinators to the family, and the answers. Kept apart from the request row,
-- which caregivers offered the booking can read.
create table public.request_questions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.booking_requests (id) on delete cascade,
  question text not null check (char_length(trim(question)) between 5 and 1000),
  asked_by uuid references public.profiles (id) on delete set null,
  asked_at timestamptz not null default now(),
  answer text check (char_length(answer) <= 2000),
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  check ((answer is null) = (answered_at is null))
);
create index request_questions_request on public.request_questions (request_id, asked_at);
create unique index request_questions_one_open on public.request_questions (request_id) where answered_at is null;

create trigger audit_row after insert or update or delete on public.request_questions
  for each row execute function private.audit_row();

alter table public.request_questions enable row level security;
grant select on public.request_questions to authenticated;
revoke insert, update, delete on public.request_questions from authenticated;
revoke all on public.request_questions from anon;
grant all on public.request_questions to service_role;

create policy "family and staff read request questions" on public.request_questions
  for select to authenticated using (
    (select private.is_staff())
    or exists (
      select 1 from public.booking_requests r
      where r.id = request_id
        and (r.family_profile_id = (select private.current_profile_id()) or private.contact_can_manage(r.care_recipient_id))
    )
  );

-- Marks the request as being worked on, the first time only.
create or replace function private.start_review(p_request_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  update public.booking_requests
  set review_started_at = now(), review_started_by = private.current_profile_id()
  where id = p_request_id and review_started_at is null;
$$;

-- Recording the sensitive-service review counts as starting work.
create or replace function private.booking_requests_review_started()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.reviewed_at is not null and new.review_started_at is null then
    new.review_started_at := new.reviewed_at;
    new.review_started_by := new.reviewed_by;
  end if;
  return new;
end;
$$;
create trigger booking_requests_review_started before update of reviewed_at on public.booking_requests
  for each row execute function private.booking_requests_review_started();

-- So does shortlisting a caregiver.
create or replace function private.shortlists_start_review()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.start_review(new.request_id);
  return new;
end;
$$;
create trigger shortlists_start_review after insert on public.shortlists
  for each row execute function private.shortlists_start_review();

create or replace function public.start_request_review(p_request_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
begin
  perform private.start_review(req.id);
end;
$$;

-- A coordinator asks the family one question at a time. The family is emailed and texted; the
-- text leaves the question out, as texts never carry care details.
create or replace function public.ask_request_question(p_request_id uuid, p_question text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.booking_requests := private.open_request_for_staff(p_request_id);
  new_id uuid;
begin
  if length(trim(coalesce(p_question, ''))) < 5 then
    raise exception 'Write the question for the family' using errcode = 'P0001', hint = 'question';
  end if;
  if exists (select 1 from public.request_questions q where q.request_id = req.id and q.answered_at is null) then
    raise exception 'A question is already waiting for the family. Record their answer first'
      using errcode = 'P0001', hint = 'question';
  end if;
  insert into public.request_questions (request_id, question, asked_by)
  values (req.id, left(trim(p_question), 1000), private.current_profile_id())
  returning id into new_id;
  perform private.start_review(req.id);
  perform private.enqueue(req.family_profile_id, 'request_info_needed',
    jsonb_build_object('request_id', req.id, 'question', left(trim(p_question), 1000),
                       'service', (select s.name from public.services s where s.code = req.service_code),
                       'recipient', (select split_part(trim(cr.name), ' ', 1) from public.care_recipients cr where cr.id = req.care_recipient_id)),
    'request_info_needed:' || new_id);
  return new_id;
end;
$$;

-- The family answers on the request page; staff may also record an answer given by phone.
create or replace function public.answer_request_question(p_question_id uuid, p_answer text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.request_questions;
  req public.booking_requests;
  by_staff boolean := private.is_staff();
begin
  select * into q from public.request_questions where id = p_question_id for update;
  if q.id is null then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;
  req := case when by_staff then private.open_request_for_staff(q.request_id) else private.family_side(q.request_id) end;
  if req.status not in ('requested', 'shortlisted') then
    raise exception 'This request is closed' using errcode = 'P0001', hint = 'status';
  end if;
  if q.answered_at is not null then
    raise exception 'This question has already been answered' using errcode = 'P0001', hint = 'answer';
  end if;
  if length(trim(coalesce(p_answer, ''))) < 2 then
    raise exception 'Write your answer' using errcode = 'P0001', hint = 'answer';
  end if;
  update public.request_questions
  set answer = left(trim(p_answer), 2000), answered_at = now(), answered_by = private.current_profile_id()
  where id = q.id;
  if not by_staff then
    perform private.enqueue_staff('request_info_reply_staff',
      jsonb_build_object('request_id', req.id, 'service', (select s.name from public.services s where s.code = req.service_code)),
      'request_info_reply:' || q.id);
  end if;
end;
$$;

revoke execute on function private.start_review(uuid) from public, anon, authenticated;
revoke execute on function public.start_request_review(uuid) from public, anon;
revoke execute on function public.ask_request_question(uuid, text) from public, anon;
revoke execute on function public.answer_request_question(uuid, text) from public, anon;
grant execute on function public.start_request_review(uuid) to authenticated;
grant execute on function public.ask_request_question(uuid, text) to authenticated;
grant execute on function public.answer_request_question(uuid, text) to authenticated;
