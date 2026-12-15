-- Phone verification by SMS is paused until an SMS provider is chosen.
-- Turn it back on by setting the value to true; the app reads it on every request.
-- Public so a signed-in family or caregiver session can read it.
insert into public.settings (key, value, is_public, description)
values (
  'require_phone_verification', 'false', true,
  'When true, families and caregivers must verify their phone by SMS code before using their dashboard. Paused until an SMS provider is chosen.'
)
on conflict (key) do nothing;
