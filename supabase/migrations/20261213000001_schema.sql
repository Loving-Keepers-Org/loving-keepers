-- Loving Keepers: core schema.
-- Conventions (PRD "Data model"):
--   * every table has id (uuid), created_at, updated_at
--   * money columns end in _kobo and are whole numbers (bigint)
--   * rates are stored as basis points (_bps, 2000 = 20%) so all maths stays in integers
--   * times are timestamptz (stored UTC, shown in Africa/Lagos by the app)

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('family', 'caregiver', 'coordinator', 'admin');
create type public.profile_status as enum ('active', 'suspended', 'deleted');
create type public.caregiver_status as enum ('applied', 'checks', 'interview', 'approved', 'suspended', 'rejected');
create type public.caregiver_service_status as enum ('pending', 'approved', 'rejected');
create type public.document_type as enum ('id', 'certificate', 'reference', 'police_certificate', 'other');
create type public.document_status as enum ('uploaded', 'verified', 'rejected', 'expired');
create type public.check_type as enum ('id', 'address', 'guarantor', 'reference', 'interview', 'practical');
create type public.check_result as enum ('pending', 'passed', 'failed');
create type public.age_band as enum ('infant', 'child', 'teen', 'adult', 'older_adult');
create type public.consent_basis as enum ('recipient_consent', 'legal_authority', 'parent_or_guardian');
create type public.consent_subject as enum (
  'background_checks', 'provider_agreement', 'recipient_care', 'authorised_contact_sharing', 'privacy_notice'
);
-- A request moves requested -> shortlisted -> booked, or ends as no_match / cancelled.
create type public.request_status as enum ('requested', 'shortlisted', 'booked', 'no_match', 'cancelled');
-- A booking is created when the family picks a caregiver.
create type public.booking_status as enum (
  'awaiting_payment', 'confirmed', 'in_progress', 'review_window', 'issue_raised', 'completed', 'cancelled'
);
create type public.package_kind as enum ('shift', 'weekly', 'monthly');
create type public.offer_status as enum ('sent', 'accepted', 'declined', 'expired');
create type public.payment_status as enum ('initialized', 'paid', 'failed', 'refunded', 'partially_refunded');
create type public.refund_status as enum ('pending', 'processed', 'failed');
create type public.payout_status as enum ('pending', 'eligible', 'on_hold', 'released', 'failed');
create type public.issue_type as enum ('complaint', 'dispute', 'incident', 'emergency');
create type public.issue_severity as enum ('low', 'medium', 'high', 'critical');
create type public.issue_status as enum ('open', 'investigating', 'resolved', 'closed');
create type public.notification_channel as enum ('email', 'sms', 'whatsapp');
create type public.notification_status as enum ('queued', 'sent', 'failed');

-- ---------------------------------------------------------------------------
-- Reference data (rate card lives here, never in code)
-- ---------------------------------------------------------------------------
create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  city text not null default 'Lagos',
  active boolean not null default true,
  centre_lat double precision not null,
  centre_lng double precision not null,
  radius_km numeric(5,1) not null check (radius_km > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  is_clinical boolean not null default false,
  active boolean not null default true,
  hourly_rate_kobo bigint not null check (hourly_rate_kobo > 0),
  min_hours integer not null check (min_hours > 0),
  needs_review boolean not null default false,       -- sensitive: coordinator review before profiles are sent
  transport_at_cost boolean not null default false,  -- hospital accompaniment: transport billed at cost
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Nursing is not offered at launch: a clinical service can never be active.
  constraint services_no_active_clinical check (not (is_clinical and active))
);

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  service_code text references public.services (code) on update cascade, -- null = any non-clinical service
  kind public.package_kind not null,
  hours numeric(4,1) not null check (hours > 0),   -- hours per day/shift
  days integer not null check (days > 0),          -- shift: 1; weekly and monthly: working days per week
  price_kobo bigint not null check (price_kobo > 0),
  commission_bps integer not null check (commission_bps between 0 and 10000),
  special_needs_uplift boolean not null default false, -- settings.special_needs_package_uplift_bps applies
  needs_review boolean not null default false,         -- overnight and live-in are sensitive
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  is_public boolean not null default false, -- readable by the public site (rate card, fees)
  description text not null default '',
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role public.user_role not null default 'family',
  full_name text not null default '',
  phone text,
  phone_verified boolean not null default false,
  email text,
  country text not null default 'NG' check (country ~ '^[A-Z]{2}$'),
  status public.profile_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.settings
  add constraint settings_updated_by_fkey foreign key (updated_by) references public.profiles (id) on delete set null;

create table public.caregivers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  date_of_birth date,
  home_area_id uuid references public.service_areas (id),
  home_lat double precision,
  home_lng double precision,
  travel_radius_km integer not null default 10 check (travel_radius_km between 1 and 100),
  languages text[] not null default '{}',
  years_experience integer check (years_experience >= 0),
  age_groups public.age_band[] not null default '{}',
  bio text not null default '',
  photo_path text,
  application_step integer not null default 1, -- wizard progress saved between steps
  status public.caregiver_status not null default 'applied',
  reliability_strikes integer not null default 0 check (reliability_strikes >= 0),
  agreement_version text,
  agreement_accepted_at timestamptz,
  paystack_subaccount_code text,
  bank_name text,
  account_last4 text check (account_last4 ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.caregiver_services (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  service_code text not null references public.services (code) on update cascade,
  status public.caregiver_service_status not null default 'pending',
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (caregiver_id, service_code)
);

create table public.caregiver_documents (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  type public.document_type not null,
  storage_path text not null,
  status public.document_status not null default 'uploaded',
  expires_on date,
  reviewed_by uuid references public.profiles (id),
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.caregiver_references (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  name text not null,
  phone text not null,
  relationship text not null default '',
  contacted_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.caregiver_checks (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  check_type public.check_type not null,
  result public.check_result not null default 'pending',
  provider_ref text, -- pass/fail reference from the ID provider; full ID numbers are never stored
  checked_by uuid references public.profiles (id),
  checked_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.caregiver_strikes (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  booking_id uuid, -- fk added below
  reason text not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.availability (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday, Lagos local time
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table public.availability_blocks (
  id uuid primary key default gen_random_uuid(),
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

-- ---------------------------------------------------------------------------
-- Families and care recipients
-- ---------------------------------------------------------------------------
create table public.care_recipients (
  id uuid primary key default gen_random_uuid(),
  family_profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  age_band public.age_band not null,
  address text not null default '',
  area_id uuid references public.service_areas (id),
  lat double precision,
  lng double precision,
  health_notes text not null default '',
  mobility_notes text not null default '',
  routines text not null default '',
  emergency_contact_name text not null default '',
  emergency_contact_phone text not null default '',
  consent_basis public.consent_basis,
  consent_by text,                 -- who consented (the recipient, or the person with legal authority)
  consent_wording_version text,
  consent_recorded_at timestamptz, -- set by the database, never by the browser
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Special Needs Support Passport: one per recipient; version bumps on every change.
create table public.support_passports (
  id uuid primary key default gen_random_uuid(),
  care_recipient_id uuid not null unique references public.care_recipients (id) on delete cascade,
  communication text not null default '',
  routines text not null default '',
  sensory text not null default '',
  triggers text not null default '',
  mobility text not null default '',
  appointments text not null default '',
  do_not_do text not null default '',
  version integer not null default 1,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Family Care Circle
create table public.authorised_contacts (
  id uuid primary key default gen_random_uuid(),
  family_profile_id uuid not null references public.profiles (id) on delete cascade,
  care_recipient_id uuid not null references public.care_recipients (id) on delete cascade,
  contact_profile_id uuid references public.profiles (id) on delete cascade,
  invite_email text,
  invite_phone text,
  can_view_updates boolean not null default true,
  can_manage_bookings boolean not null default false,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (contact_profile_id is not null or invite_email is not null or invite_phone is not null),
  unique (care_recipient_id, contact_profile_id)
);

create table public.family_blocks (
  id uuid primary key default gen_random_uuid(),
  family_profile_id uuid not null references public.profiles (id) on delete cascade,
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_profile_id, caregiver_id)
);

create table public.care_circle_subscriptions (
  id uuid primary key default gen_random_uuid(),
  family_profile_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  amount_kobo bigint not null check (amount_kobo >= 0),
  recorded_by uuid references public.profiles (id),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

-- Consent records: who, when and which wording version.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade, -- who gave it
  subject public.consent_subject not null,
  subject_id uuid,                -- e.g. the care recipient or authorised contact row
  wording_version text not null,
  given_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Requests, matching and bookings
-- ---------------------------------------------------------------------------
create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  family_profile_id uuid not null references public.profiles (id) on delete cascade,
  care_recipient_id uuid not null references public.care_recipients (id),
  service_code text not null references public.services (code) on update cascade,
  package_code text references public.packages (code) on update cascade,
  area_id uuid references public.service_areas (id), -- copied from the recipient so matching never needs the address
  start_at timestamptz not null,
  end_at timestamptz not null,
  hours numeric(6,2) not null check (hours > 0),
  schedule_rule jsonb,            -- recurring pattern for weekly/monthly packages
  duties text not null default '',
  notes text not null default '',
  quoted_service_kobo bigint not null check (quoted_service_kobo >= 0), -- server-calculated
  is_diaspora boolean not null default false,
  urgent_override_by uuid references public.profiles (id), -- coordinator allowed start inside 24 hours
  status public.request_status not null default 'requested',
  no_match_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.booking_requests (id),
  caregiver_id uuid not null references public.caregivers (id),
  family_profile_id uuid not null references public.profiles (id), -- copied from the request for access rules
  care_recipient_id uuid not null references public.care_recipients (id),
  status public.booking_status not null default 'awaiting_payment',
  start_at timestamptz not null,
  end_at timestamptz not null,
  service_kobo bigint not null check (service_kobo >= 0),
  transport_kobo bigint not null default 0 check (transport_kobo >= 0),
  fee_kobo bigint not null check (fee_kobo >= 0),             -- payment and protection fee, paid by the family
  assessment_fee_kobo bigint not null default 0 check (assessment_fee_kobo >= 0),
  assessment_credit_kobo bigint not null default 0 check (assessment_credit_kobo >= 0),
  commission_bps integer not null check (commission_bps between 0 and 10000), -- frozen at booking time
  commission_kobo bigint not null check (commission_kobo >= 0),
  caregiver_net_kobo bigint not null check (caregiver_net_kobo >= 0),
  confirmed_at timestamptz,
  review_window_ends_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at),
  check (commission_kobo + caregiver_net_kobo = service_kobo)
);

alter table public.caregiver_strikes
  add constraint caregiver_strikes_booking_id_fkey foreign key (booking_id) references public.bookings (id);

create table public.shortlists (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.booking_requests (id) on delete cascade,
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  score numeric(8,3) not null default 0,
  reasons jsonb not null default '[]',
  availability_confirmed boolean not null default false,
  confirmed_by uuid references public.profiles (id),
  sent_to_family_at timestamptz,
  chosen boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, caregiver_id)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  caregiver_id uuid not null references public.caregivers (id) on delete cascade,
  status public.offer_status not null default 'sent',
  decline_reason text,
  expires_at timestamptz,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  check_in_at timestamptz,
  check_in_lat double precision,
  check_in_lng double precision,
  check_out_at timestamptz,
  check_out_lat double precision,
  check_out_lng double precision,
  caregiver_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out_at is null or check_in_at is not null),
  check (check_out_at is null or check_out_at > check_in_at)
);

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  payer_profile_id uuid not null references public.profiles (id),
  paystack_reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0), -- total charged, fee included
  fee_kobo bigint not null check (fee_kobo >= 0),
  currency text not null default 'NGN',
  card_country text,
  channel text,
  status public.payment_status not null default 'initialized',
  paid_at timestamptz,
  verified_at timestamptz,
  raw_event jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  amount_kobo bigint not null check (amount_kobo > 0),
  reason text not null,
  paystack_refund_id text unique,
  status public.refund_status not null default 'pending',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id),
  caregiver_id uuid not null references public.caregivers (id),
  amount_kobo bigint not null check (amount_kobo >= 0),
  held_kobo bigint not null default 0 check (held_kobo >= 0), -- only the disputed part is held
  status public.payout_status not null default 'pending',
  eligible_at timestamptz,
  released_at timestamptz,
  released_by uuid references public.profiles (id),
  paystack_transfer_code text,
  hold_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (held_kobo <= amount_kobo)
);

-- Idempotency for the Paystack webhook: one row per processed event.
create table public.paystack_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Aftercare, support and messaging
-- ---------------------------------------------------------------------------
create table public.issues (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
  raised_by uuid not null references public.profiles (id),
  type public.issue_type not null,
  severity public.issue_severity not null default 'medium',
  description text not null,
  disputed_kobo bigint not null default 0 check (disputed_kobo >= 0),
  status public.issue_status not null default 'open',
  owner_id uuid references public.profiles (id),
  notes text not null default '',
  outcome text,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id),
  family_profile_id uuid not null references public.profiles (id),
  caregiver_id uuid not null references public.caregivers (id),
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  channel public.notification_channel not null,
  template text not null,
  payload jsonb not null default '{}',
  status public.notification_status not null default 'queued',
  provider_ref text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null, -- null = system (webhook, cron)
  action text not null,       -- insert | update | delete
  entity text not null,       -- table name
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes for the access rules and the admin boards
-- ---------------------------------------------------------------------------
create index on public.caregiver_services (caregiver_id);
create index on public.caregiver_documents (caregiver_id);
create index on public.caregiver_references (caregiver_id);
create index on public.caregiver_checks (caregiver_id);
create index on public.caregiver_strikes (caregiver_id, created_at);
create index on public.availability (caregiver_id);
create index on public.availability_blocks (caregiver_id);
create index on public.care_recipients (family_profile_id);
create index on public.authorised_contacts (contact_profile_id);
create index on public.authorised_contacts (care_recipient_id);
create index on public.authorised_contacts (lower(invite_email));
create index on public.consents (profile_id);
create index on public.booking_requests (family_profile_id);
create index on public.booking_requests (status, start_at);
create index on public.bookings (family_profile_id);
create index on public.bookings (caregiver_id, start_at);
create index on public.bookings (care_recipient_id);
create index on public.bookings (status, start_at);
create index on public.shortlists (request_id);
create index on public.offers (caregiver_id);
create index on public.offers (booking_id);
create index on public.visits (booking_id);
create index on public.payments (booking_id);
create index on public.refunds (payment_id);
create index on public.payouts (caregiver_id);
create index on public.payouts (status, eligible_at);
create index on public.issues (booking_id);
create index on public.issues (status);
create index on public.reviews (caregiver_id);
create index on public.notifications (profile_id);
create index on public.notifications (status);
create index on public.audit_log (entity, entity_id);
create index on public.audit_log (created_at);
