-- The public site explains when families confirm a visit and when caregivers are paid, so these
-- two timings become readable by signed-out visitors like the rest of the rate card.
update public.settings set is_public = true where key in ('review_window_hours', 'payout_delay_hours');
