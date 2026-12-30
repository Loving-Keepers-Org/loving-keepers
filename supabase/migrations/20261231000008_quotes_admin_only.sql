-- Custom quotes are for admins only: coordinators can no longer see, write, send or withdraw
-- them, and only admins are emailed when a family declines. Families' access is unchanged.

drop policy "staff read quotes" on public.quotes;
drop policy "staff add draft quotes" on public.quotes;
drop policy "staff edit draft quotes" on public.quotes;
drop policy "staff delete draft quotes" on public.quotes;

create policy "admins read quotes" on public.quotes
  for select to authenticated using ((select private.is_admin()));
create policy "admins add draft quotes" on public.quotes
  for insert to authenticated
  with check ((select private.is_admin()) and status = 'draft' and request_id is null and family_profile_id is null and sent_at is null);
create policy "admins edit draft quotes" on public.quotes
  for update to authenticated
  using ((select private.is_admin()) and status = 'draft')
  with check ((select private.is_admin()) and status = 'draft' and request_id is null and family_profile_id is null and sent_at is null);
create policy "admins delete draft quotes" on public.quotes
  for delete to authenticated using ((select private.is_admin()) and status = 'draft');

-- send_quote and withdraw_quote: unchanged apart from require_admin in place of require_staff.
create or replace function public.send_quote(p_quote_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  perform private.require_admin();
  select * into q from public.quotes where id = p_quote_id for update;
  if q.id is null then
    raise exception 'Quote not found' using errcode = 'P0002';
  end if;
  if q.status not in ('draft', 'sent') then
    raise exception 'This quote has already been answered or withdrawn' using errcode = 'P0001', hint = 'status';
  end if;
  if private.quote_expired(q) then
    raise exception 'Set an expiry date from today on' using errcode = 'P0001', hint = 'expires_on';
  end if;
  if q.expires_on > q.start_date then
    raise exception 'The quote must expire on or before the day care starts' using errcode = 'P0001', hint = 'expires_on';
  end if;
  if (q.start_date + q.start_time) at time zone 'Africa/Lagos' <= now() then
    raise exception 'Choose a start in the future' using errcode = 'P0001', hint = 'start_date';
  end if;
  if not private.quote_has_days(q) then
    raise exception 'None of the chosen days falls between the start and end dates' using errcode = 'P0001', hint = 'weekdays';
  end if;
  if not exists (select 1 from public.services s where s.code = q.service_code and s.active) then
    raise exception 'Choose a service we offer' using errcode = 'P0001', hint = 'service_code';
  end if;

  update public.quotes set status = 'sent', sent_at = now() where id = q.id;
  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  values (
    null, 'email', 'quote_sent',
    jsonb_build_object(
      'to_first', split_part(trim(q.full_name), ' ', 1), 'quote_id', q.id, 'title', trim(q.title),
      'service', (select s.name from public.services s where s.code = q.service_code),
      'price_kobo', q.price_kobo, 'expires_on', q.expires_on, 'start_date', q.start_date),
    lower(trim(q.email)),
    'quote_sent:' || q.id || ':' || extract(epoch from now())::bigint
  )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

create or replace function public.withdraw_quote(p_quote_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  perform private.require_admin();
  select * into q from public.quotes where id = p_quote_id for update;
  if q.id is null then
    raise exception 'Quote not found' using errcode = 'P0002';
  end if;
  if q.status <> 'sent' then
    raise exception 'Only a sent quote that has not been answered can be withdrawn' using errcode = 'P0001', hint = 'status';
  end if;
  update public.quotes set status = 'withdrawn' where id = q.id;
end;
$$;

-- decline_quote: the email goes to active admins only.
create or replace function public.decline_quote(p_quote_id uuid, p_reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  q public.quotes;
  a uuid;
  why text := coalesce(nullif(left(trim(coalesce(p_reason, '')), 500), ''), '');
begin
  q := private.open_quote_for_family(p_quote_id);
  update public.quotes
  set status = 'declined', responded_at = now(), family_profile_id = private.current_profile_id(),
      decline_reason = nullif(why, '')
  where id = q.id;
  for a in select id from public.profiles where role = 'admin' and status = 'active' loop
    perform private.enqueue(a, 'quote_declined_staff',
      jsonb_build_object('quote_id', q.id, 'title', trim(q.title), 'name', q.full_name, 'reason', why),
      'quote_declined:' || q.id, array['email']);
  end loop;
end;
$$;
