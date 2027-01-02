-- Admin overview figures: headline numbers for a period against the one before, a series for the
-- chart, and the request funnel. One call, worked out in the database, in Lagos time.
--
-- Money figures (paid in, our share) are for admins only; coordinators get null for them.
-- Paid in: booking payments and placement fees received. Our share: what Loving Keepers keeps from
-- those payments (everything except the caregiver's net amount), before refunds and Paystack fees.

begin;

create or replace function public.admin_overview(p_period text default '7d')
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  tz constant text := 'Africa/Lagos';
  today timestamp := date_trunc('day', now() at time zone tz);
  f timestamp; t timestamp; pf timestamp; step interval;
  fa timestamptz; ta timestamptz; pfa timestamptz;
  money boolean := private.is_admin();
  out jsonb;
begin
  perform private.require_staff();
  case p_period
    when 'today' then f := today; t := today + interval '1 day'; step := interval '1 hour';
    when '30d' then f := today - interval '29 days'; t := today + interval '1 day'; step := interval '1 day';
    when '12m' then f := date_trunc('month', today) - interval '11 months'; t := date_trunc('month', today) + interval '1 month'; step := interval '1 month';
    else f := today - interval '6 days'; t := today + interval '1 day'; step := interval '1 day';
  end case;
  pf := case when p_period = '12m' then f - interval '12 months' else f - (t - f) end;
  fa := f at time zone tz; ta := t at time zone tz; pfa := pf at time zone tz;

  with pay as (
    select p.paid_at at time zone tz as at, p.amount_kobo as paid,
           case when p.confirms_booking then p.amount_kobo - b.caregiver_net_kobo else p.amount_kobo end as ours
    from public.payments p join public.bookings b on b.id = p.booking_id
    where p.status in ('paid', 'refunded', 'partially_refunded') and p.paid_at >= pfa and p.paid_at < ta
    union all
    select pp.paid_at at time zone tz, pp.amount_kobo, pp.amount_kobo
    from public.placement_payments pp
    where pp.status = 'paid' and pp.paid_at >= pfa and pp.paid_at < ta
  ),
  vis as (
    select v.check_out_at at time zone tz as at from public.visits v where v.check_out_at >= pfa and v.check_out_at < ta
  ),
  appr as (
    select e.created_at at time zone tz as at from public.caregiver_status_events e
    where e.to_status = 'approved' and e.created_at >= pfa and e.created_at < ta
  ),
  buckets as (
    select b, b + step as e from generate_series(f, t - step, step) b
  ),
  req as (
    select r.id, r.status,
           exists (select 1 from public.shortlists s where s.request_id = r.id and s.sent_to_family_at is not null) as matched,
           exists (select 1 from public.bookings k where k.request_id = r.id and k.confirmed_at is not null) as paid,
           exists (select 1 from public.bookings k where k.request_id = r.id and k.status = 'completed') as done
    from public.booking_requests r where r.created_at >= fa and r.created_at < ta
  )
  select jsonb_build_object(
    'period', coalesce(nullif(p_period, ''), '7d'),
    'money', money,
    'kpi', jsonb_build_object(
      'paid_in', case when money then (select coalesce(sum(paid), 0) from pay where at >= f) end,
      'paid_in_prev', case when money then (select coalesce(sum(paid), 0) from pay where at < f) end,
      'ours', case when money then (select coalesce(sum(ours), 0) from pay where at >= f) end,
      'ours_prev', case when money then (select coalesce(sum(ours), 0) from pay where at < f) end,
      'visits', (select count(*) from vis where at >= f),
      'visits_prev', (select count(*) from vis where at < f),
      'caregivers', (select count(*) from public.caregivers c where c.status = 'approved'),
      'approved', (select count(*) from appr where at >= f),
      'approved_prev', (select count(*) from appr where at < f)
    ),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'at', to_char(bk.b, 'YYYY-MM-DD"T"HH24:MI'),
        'paid_in', case when money then (select coalesce(sum(paid), 0) from pay where at >= bk.b and at < bk.e) end,
        'ours', case when money then (select coalesce(sum(ours), 0) from pay where at >= bk.b and at < bk.e) end,
        'visits', (select count(*) from vis where at >= bk.b and at < bk.e)
      ) order by bk.b)
      from buckets bk
    ),
    'funnel', jsonb_build_object(
      'requests', (select count(*) from req),
      'matched', (select count(*) from req where matched or status in ('shortlisted', 'booked')),
      'paid', (select count(*) from req where paid),
      'completed', (select count(*) from req where done)
    )
  ) into out;
  return out;
end;
$$;

revoke all on function public.admin_overview(text) from public, anon;
grant execute on function public.admin_overview(text) to authenticated;

commit;
