-- The caregiver waitlist asks about the caregiver certificate, the Basic Life Support (BLS)
-- certificate and the police character certificate: has one, willing to get one, or not planning
-- to. Approval needs the first two (20261231000013); the police certificate helps. People who
-- joined before this have no answer (null: not asked).

alter table public.caregiver_waitlist
  add column caregiver_certificate text check (caregiver_certificate in ('has', 'willing', 'no')),
  add column bls_certificate text check (bls_certificate in ('has', 'willing', 'no')),
  add column police_certificate text check (police_certificate in ('has', 'willing', 'no'));

comment on column public.caregiver_waitlist.caregiver_certificate is 'has, willing (to get one) or no; null if joined before the question was asked';
