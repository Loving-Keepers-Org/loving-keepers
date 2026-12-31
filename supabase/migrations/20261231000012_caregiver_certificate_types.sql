-- Two documents every caregiver must now provide: a caregiver certificate and a Basic Life Support
-- (BLS) certificate. Added on their own, as a new enum value can only be used once committed.
alter type public.document_type add value if not exists 'caregiver_certificate';
alter type public.document_type add value if not exists 'bls_certificate';
