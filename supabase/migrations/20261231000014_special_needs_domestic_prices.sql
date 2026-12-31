-- New prices for special-needs care and domestic help (kobo), set by the business on 31 December 2026,
-- to fit the rate card from 20261231000011. Requests already sent keep the price they were quoted.
update public.packages k
set price_kobo = p.price
from (values
  ('special_needs_companion_daily',    2500000),
  ('special_needs_companion_weekly',  10000000),
  ('special_needs_companion_monthly', 35000000),
  ('domestic_help_daily',              1500000),
  ('domestic_help_weekly',             6000000),
  ('domestic_help_monthly',           20000000)
) as p(code, price)
where k.code = p.code;
