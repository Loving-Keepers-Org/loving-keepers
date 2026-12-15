-- Launch rate card, packages, Lagos service areas and business settings (PRD "Business rules").
-- This is a migration, not seed.sql, so production gets it too. Admins change these values in the
-- settings editor; the app never hard-codes them. Re-running is safe (on conflict do nothing).

insert into public.services (code, name, description, hourly_rate_kobo, min_hours, needs_review, transport_at_cost, sort_order)
values
  ('domestic_help', 'Domestic and daily living help',
   'Cleaning, laundry, meal preparation and help with everyday tasks at home.', 160000, 5, false, false, 1),
  ('companionship', 'Companionship, home and elderly support',
   'Company, conversation, light help at home and support for older adults.', 200000, 5, false, false, 2),
  ('childcare', 'Childcare / nanny',
   'Care for babies and children at home: feeding, play, naps and school runs.', 200000, 5, false, false, 3),
  ('appointment_accompaniment', 'Hospital and appointment accompaniment',
   'A caregiver goes with your relative to appointments and back. Transport is charged at cost.', 250000, 5, false, true, 4),
  ('postpartum', 'Mother and baby (postpartum)',
   'Help for a new mother at home: rest, meals, baby care and household support.', 250000, 5, true, false, 5),
  ('special_needs_companion', 'Special-needs companion',
   'A trained companion who follows the Special Needs Support Passport for your child or relative.', 300000, 5, true, false, 6)
on conflict (code) do nothing;

insert into public.packages (code, name, service_code, kind, hours, days, price_kobo, commission_bps, special_needs_uplift, needs_review, sort_order)
values
  ('day_shift',        'Day shift (10 hours)',                       null, 'shift',   10, 1,  1800000, 2000, false, false, 1),
  ('overnight_shift',  'Overnight shift (12 hours)',                 null, 'shift',   12, 1,  2000000, 2000, false, true,  2),
  ('weekly_live_out',  'Weekly, live-out (5 days × 8 hours)',        null, 'weekly',   8, 5,  5500000, 2000, false, false, 3),
  ('monthly_live_out', 'Monthly, live-out (Mon–Fri, 8 hours a day)', null, 'monthly',  8, 5, 20000000, 1500, true,  false, 4),
  ('monthly_live_in',  'Monthly, live-in (6 days a week)',           null, 'monthly', 24, 6, 22000000, 1500, true,  true,  5)
on conflict (code) do nothing;

-- Placeholder clusters until the care lead confirms the 2–3 launch neighbourhoods.
insert into public.service_areas (name, city, active, centre_lat, centre_lng, radius_km)
values
  ('Lekki and Victoria Island', 'Lagos', true, 6.4474, 3.4723, 12),
  ('Ikeja and Maryland',        'Lagos', true, 6.5960, 3.3530, 8),
  ('Yaba and Surulere',         'Lagos', true, 6.5000, 3.3620, 7)
on conflict (name) do nothing;

insert into public.settings (key, value, is_public, description)
values
  ('payment_mode', '"split_at_payment"', true,
   'split_at_payment until a bank escrow partner signs; then hold_and_release. Never promise protected payments in split mode.'),
  ('commission_bps', '{"hourly": 2000, "shift": 2000, "weekly": 2000, "monthly": 1500}', true,
   'Commission taken from the service amount, in basis points (2000 = 20%). Packages carry their own copy.'),
  ('family_fee_bps', '{"local": 300, "international": 500}', true,
   'Payment and protection fee paid by the family on top of the service amount.'),
  ('care_assessment_fee_kobo', '1000000', true,
   'Charged once for special-needs and diaspora bookings, credited against the first booking.'),
  ('special_needs_package_uplift_bps', '2000', true,
   'Added to monthly package prices for special-needs care.'),
  ('family_care_circle_monthly_kobo', '2000000', true,
   'Family Care Circle subscription. Recorded manually at launch; billed from January.'),
  ('min_hours', '5', true,
   'Default minimum booking length in hours. Each service also has its own min_hours.'),
  ('min_lead_time_hours', '24', true,
   'Bookings start at least this many hours ahead unless a coordinator overrides.'),
  ('review_window_hours', '24', false,
   'Hours after check-out the family has to confirm or raise an issue.'),
  ('payout_delay_hours', '24', false,
   'Payout becomes eligible this many hours after check-out when no issue is raised.'),
  ('travel_buffer_minutes', '60', false,
   'Gap required between a caregiver''s bookings in different areas.'),
  ('cancellation_rules',
   '{"family": [{"min_hours_before": 24, "caregiver_share_bps": 0}, {"min_hours_before": 5, "caregiver_share_bps": 2500}, {"min_hours_before": 0, "caregiver_share_bps": 5000}], "caregiver": {"refund_bps": 10000, "strikes": 1}}',
   true,
   'Family cancellations: the first rule whose min_hours_before is met applies; the rest of the service amount is refunded. No-shows use the last rule.'),
  ('reliability', '{"strikes_to_suspend": 3, "window_days": 90}', false,
   'Strikes within the window that suspend a caregiver until a coordinator reviews them.'),
  ('buyout_months_of_pay', '1', true,
   'Buy-out fee if a family hires a caregiver directly: months of the caregiver''s pay for that service.'),
  ('agreement_version', '"2026-12-v1"', false,
   'Current Independent Service Provider Agreement version caregivers accept.'),
  ('consent_wording_version', '"2026-12-v1"', false,
   'Current wording version for consent records.'),
  ('signed_url_ttl_seconds', '600', false,
   'Lifetime of signed links to private files. Must not exceed 600.'),
  ('document_max_bytes', '10485760', false,
   'Largest caregiver document upload (10 MB).')
on conflict (key) do nothing;
