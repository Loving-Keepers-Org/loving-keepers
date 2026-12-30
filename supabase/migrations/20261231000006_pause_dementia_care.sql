-- Dementia care is paused: families can no longer see or request it. The service and its plans are
-- kept, switched off, so an admin can offer it again from Settings (tick "Offered" on the service
-- and its three plans). Requests and bookings already made are unaffected.
update public.services set active = false where code = 'dementia_care';
update public.packages set active = false where service_code = 'dementia_care';
