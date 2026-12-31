-- New prices for daily, weekly and monthly plans (kobo), as set by the business on 31 December 2026.
-- Requests already sent keep the price they were quoted; only new requests use these.
update public.packages k
set price_kobo = p.price
from (values
  ('companionship_daily',    1800000),
  ('companionship_weekly',   6500000),
  ('companionship_monthly', 25000000),
  ('personal_care_daily',    1800000),
  ('personal_care_weekly',   6500000),
  ('personal_care_monthly', 25000000),
  ('childcare_daily',        1500000),
  ('childcare_weekly',       6000000),
  ('childcare_monthly',     20000000),
  ('postpartum_daily',       2000000),
  ('postpartum_weekly',      8500000),
  ('postpartum_monthly',    30000000)
) as p(code, price)
where k.code = p.code;
