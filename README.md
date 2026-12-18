# Loving Keepers

Web app for booking vetted, independent caregivers in Nigeria: public site, family portal, caregiver portal and admin console. The PRD is the source of truth for scope and business rules.

## Stack

Next.js 15 (App Router, TypeScript strict) · Supabase (Postgres, Auth, Storage, row level security) · Paystack · Tailwind CSS · Zod · Resend · Termii · Vercel · Sentry

## Setup

```bash
pnpm install
cp .env.example .env.local   # fill in the Supabase keys
pnpm db:link                 # asks for the project ref and database password
pnpm db:push                 # applies supabase/migrations to the linked project
pnpm db:types                # regenerates src/lib/supabase/database.types.ts
pnpm dev
```

## Checks

| Command | What it runs |
| --- | --- |
| `pnpm test` | Unit tests (money maths) |
| `pnpm db:test` | Database tests in `supabase/tests`: seeded rate card and access rules. Each file runs in a transaction that is rolled back |
| `pnpm typecheck` / `pnpm lint` | TypeScript and ESLint |

## Database

| Migration | Contents |
| --- | --- |
| `…01_schema.sql` | All tables from the PRD data model. Money in whole kobo, rates in basis points |
| `…02_functions_and_triggers.sql` | Access-rule helpers (in the unexposed `private` schema), profile creation on sign-up, column guards, passport versioning, audit log triggers |
| `…03_rls.sql` | Row level security on every table |
| `…04_storage.sql` | Private buckets for caregiver documents and photos |
| `…05_reference_data.sql` | Launch rate card, packages, Lagos areas and settings |

Rules the schema enforces:

- Staff rights apply only after two-step sign-in (`aal2` in the session).
- End users can't change roles, statuses, approvals, agreement or bank fields; triggers reject it.
- Booking requests, bookings, payments, refunds and payouts are written by server code only, so a price never comes from the browser.
- A caregiver sees a recipient's address, passport and the family's phone only while a paid booking is live.
- Authorised contacts see visit records for their granted recipients and nothing else.
- Every staff or system change to people, money and settings is written to `audit_log`, which nobody can edit or delete.

Business numbers live in `services`, `packages` and `settings`. Change them there, never in code.

## Sign-in (build step 2)

- Families and caregivers sign up with email and password and confirm their email by link.
- Phone verification by SMS code is **paused** (`settings.require_phone_verification = false`) until an SMS provider is chosen. Phones are saved but unverified. Set the value to `true` to require a code before people can use their dashboard; the SMS hook and provider interface are already in place.
- Coordinators and admins must use two-step sign-in (an authenticator app) every time. The database only gives staff rights to sessions that passed it.
- Sessions end after 30 days without a visit (`src/middleware.ts`).
- `/dashboard` sends anyone signed in to the right place: their home, phone verification, or two-step sign-in.

### Supabase dashboard settings

| Where | Setting |
| --- | --- |
| Authentication → URL Configuration | Site URL: the production address. Redirect URLs: `http://localhost:3000/**` and the Vercel preview pattern, e.g. `https://loving-keepers-*.vercel.app/**` |
| Authentication → Sign In / Providers → Phone | When phone verification is switched on: turn on phone, SMS OTP expiry 600 seconds |
| Authentication → Auth Hooks → Send SMS | When phone verification is switched on: HTTPS hook to `https://<site>/api/auth/send-sms`, secret in `SUPABASE_SEND_SMS_HOOK_SECRET` |
| Authentication → Auth Hooks → Send Email | HTTPS hook to `https://<site>/api/auth/send-email`, secret in `SUPABASE_SEND_EMAIL_HOOK_SECRET`. Every sign-in and account security email is then written and sent by the app (`src/lib/notify/templates/auth.ts`) through Resend; Supabase's own templates and SMTP are not used |
| Authentication → Emails → Notifications | Optional: switch on the security notices (password, email or phone changed, sign-in method connected or removed, two-step changes). The hook sends them |
| Authentication → Sign In / Providers → Google | Client ID and secret from a Google Cloud OAuth client whose redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`. Then set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`. New Google accounts finish setting up on `/welcome` (book care or apply to work, phone, country) |
| Authentication → Multi-Factor | TOTP on |

### Making a staff account

Staff sign up like anyone else (email or Google), then an admin promotes them in the SQL editor:

```sql
update public.profiles set role = 'coordinator' where email = 'name@lovingkeepers.com';  -- or 'admin'
```

They set up two-step sign-in the next time they log in.

## Caregiver portal (build step 3)

- `/caregiver/application` opens the first unfinished step of a 5-step wizard: about you (with photo), services and travel, working times and days off, documents and references with consent to checks, then check and send. Every step saves as it goes.
- The database decides what is missing (`caregiver_application_missing()`) and refuses to submit an incomplete application (`submit_caregiver_application()`).
- Files upload from the phone straight into private storage through one-time signed links; images are shrunk first to save data. Documents open through links that expire in 10 minutes.
- After a coordinator approves them, caregivers accept the provider agreement (`accept_provider_agreement()`, current version only, time from the database clock) and add a payout account. The bank confirms the account holder's name, a Paystack subaccount is created, and only the bank name and last 4 digits are kept. Changing the account later goes through a coordinator.
- The agreement text lives in `src/content/provider-agreement.tsx`, keyed by `settings.agreement_version`. Version `2026-12-v1` is a plain-language draft until the lawyer's final text arrives.

## Caregiver pipeline (build step 4)

- `/admin/caregivers` lists applicants by stage: Applied, Checks, Interview, Approved, Suspended, Rejected, plus applications started but not sent. Oldest first. `/admin` shows the counts.
- `/admin/caregivers/<id>` shows the applicant's details, documents (open, verify or reject with a note, set an expiry date), references (mark as called), checks (record ID, address, reference, guarantor, interview and practical results), per-service approval, working hours and the stage history.
- Stages only move through `move_caregiver_stage()`. Allowed moves: Applied → Checks; Checks → Interview; Interview → Approved; Approved → Suspended; Suspended → Approved; any of these back one stage; Rejected from Applied, Checks, Interview or Suspended. Rejecting or suspending needs a reason.
- The checklist (`caregiver_checklist()`) gates each move. Interview needs a verified ID document and passed ID, address and reference checks. Approved needs those plus a passed interview, a passed practical and at least one approved service. The latest result of each check counts.
- Who recorded a check, approved a service or reviewed a document is stamped by the database from the signed-in coordinator, not taken from the form. Every move goes in `caregiver_status_events` and the audit log.
- What referees say goes in the reference check's notes, which only staff can read. Caregivers can add and remove references but cannot change one, or remove one a coordinator has called.
- Check results store the verification provider's pass/fail reference only, never a full ID or NIN number.

## Family portal (build step 5)

- `/family` lists the family's requests, the people they care for (with consent and passport status) and any care circles they have been added to.
- `/family/people/new` and `/family/people/<id>`: the care recipient's details, area, address and emergency contact. Consent is recorded only through `record_care_consent()`, which stamps who consented, on what basis and the wording version. A child, infant or teen cannot consent for themselves. Direct writes cannot set or change consent.
- `/family/people/<id>/passport`: the Special Needs Support Passport. Each save bumps the version number and records who saved it. Special-needs companionship cannot be requested until it has at least communication or routines filled in.
- Family Care Circle: invites go through `invite_care_contact()` (consent first, email required, at most 10 people). An invite links to an account with the same email straight away, or at sign-up. The member joins or declines on their dashboard. Members see the recipient's name only, never the address, health notes or passport. Members the family allows can request and cancel care.
- `/family/requests/new`: the request wizard (who, service, when, details, check). The price panel calls `quote_request()` on every change: the server works out the care price, the payment and protection fee (local or international by the account's country), the one-time care assessment fee and the minimum hours from the rate card. `create_booking_request()` checks it all again and stores the quoted price.
- `/family/requests/<id>`: what was asked for, the quoted care price, what happens next, and cancel while it is still open. No payment is taken at this step.
- Not yet: invitation emails (step 10), family ID check and payment (step 7), matching (step 6).

## Matching (build step 6)

- `/admin/requests` lists care requests by status: to match (soonest start first), waiting for the family, chosen, no match, cancelled. Sensitive requests waiting for review are marked.
- `/admin/requests/<id>`: the request, the person (including address, notes and Support Passport), the review for sensitive requests, the shortlist and the ranked caregivers.
- Filters (`private.match_rows()`): caregiver approved, approved for the service, works with the person's age group, within their travel radius (home area centre unless exact coordinates are known), free for every visit (weekly hours cover it, no day off, no other booking within the travel buffer), and not blocked by the family. Weekly and monthly requests are checked visit by visit.
- Score out of 100 from `settings.match_weights`: experience, distance, rating (half points with no ratings yet), completed bookings, a language spoken at home, and previous bookings with this family. Each part is listed as a reason with its points.
- A coordinator adds people to the shortlist, rings them, marks who is free, then sends 1 to 3 (`settings.shortlist_max_send`). Sending checks the filters again. Postpartum, special-needs, overnight and live-in requests need a written review first.
- The family sees each sent profile: first name, photo, approved services, experience, languages and rating. Never the surname or phone. Choosing one checks availability again and creates the booking, awaiting payment, with amounts from the stored quote and the rate card.
- Every coordinator change is in the audit log. A request can be closed with no match and a reason the family sees.

## Payments (build step 7)

- **Paying.** The family opens the booking, chooses where their card was issued (the fee differs), and is sent to Paystack. `prepare_checkout` works out the amount on the server from the booking and the settings; the browser never sends an amount. In `split_at_payment` mode the payment is split to the caregiver's Paystack subaccount and the platform keeps `transaction_charge` (fee plus commission). Matching only offers caregivers who have a subaccount in this mode.
- **Confirming.** Only `/api/webhooks/paystack` confirms a booking: it checks the HMAC SHA-512 signature, skips events it has already processed, asks Paystack's verify API for the real status and amount, then calls `record_paystack_charge` (service role only). A wrong amount, a payment for a booking that is no longer waiting, or a card country that does not match the fee charged raises a flag on `/admin/money` instead. The page the family returns to only re-reads the booking until the webhook has confirmed it.
- **Receipts.** `/family/bookings/[id]/receipt`, printable. The caregiver's surname and phone number appear once paid (`booking_caregiver`).
- **Refunds.** `/admin/bookings/[id]`: choose who cancelled, check the amount (`refund_quote`, from `cancellation_rules`), then send. The database records the refund, cancels the booking, sets the caregiver's share and (caregiver cancelled) adds a reliability strike, then the server asks Paystack to refund. A refusal is marked failed and flagged. The fee is kept when the family cancels and refunded when the caregiver cancels.
- **Payouts.** One payout row per paid booking. It becomes eligible `payout_delay_hours` after the last check-out; an open issue holds only its disputed amount.
- **Daily job.** `vercel.json` runs `/api/cron/daily` at 07:00 WAT with `Authorization: Bearer CRON_SECRET`: it compares the last two days of Paystack transactions with ours (`reconcile_paystack_day`) and moves due payouts to eligible.
- **Tests.** `supabase/tests/payments.test.sql` (amounts, idempotency, mismatches, refunds by rule, holds, reconciliation) and `src/app/api/webhooks/paystack/route.test.ts` (signature, verified amount, duplicates).

## Shift day (build step 8)

- **Offers.** Choosing a caregiver creates the booking and an offer (trigger `bookings_offer`). The caregiver gets an email and text and answers at `/caregiver/offers`: area, duties, visits and hours, their pay, transport, cancellation terms (written from `cancellation_rules`) and the coordinator's number. No name or address until the family pays. Declining needs a reason. Offers close after `offer_response_hours` or at the start. Coordinators can record a phone answer or send the offer again on `/admin/bookings/[id]`.
- **Today view.** `/caregiver/today` (`my_shifts`): today's visits, the address, notes and emergency contact once the booking is paid and the offer accepted. Check-in opens `check_in_early_minutes` before the start; check-in and check-out store the time, the phone's location (if allowed) and the distance from the home. Coordinators see distances over `check_in_distance_flag_m` marked. Checking out of the last visit opens the family's review window.
- **Incidents and emergencies.** Buttons on the caregiver's visit and the family's booking page call `raise_alert`, which opens an issue (emergency: critical; incident: high). The server then emails and texts every active coordinator and admin and texts the recipient's emergency contact. Each delivery is logged in `notifications` and summarised on the issue, so a coordinator can phone anyone a message missed. Open alerts head the admin overview. SMS needs `SMS_PROVIDER` set; with it unset, texts are recorded as not sent and the screens show call buttons instead.
- **Message wording** lives in `src/lib/notify/templates.ts`. Text messages carry no description, health details or location.
- **Settings added:** `offer_response_hours` 12, `check_in_early_minutes` 60, `check_in_distance_flag_m` 500, `coordinator_phone` (empty until set), `emergency_number` 112.
- **Tests.** `supabase/tests/shift_day.test.sql` (32) and `src/lib/notify/notify.test.ts`.

## After the shift (build step 9)

- **Review window.** The last check-out opens it for `review_window_hours` (24). On the booking page the family chooses "The care went well" (`confirm_completion`: the booking completes and the payout is due at once) or "Something was wrong" (`raise_family_issue`): a complaint, or a dispute naming how much of the care price to hold back. Only that amount is held. With no issue, the booking completes when the window ends (daily job, and whenever a coordinator opens the payout queue).
- **Decisions.** On `/admin/bookings/[id]` a coordinator records the decision on each open issue (`resolve_issue`). For a dispute they set how much of the disputed amount the caregiver keeps; the rest comes off the payout and can be refunded to the family through Paystack in the same step. When nothing is left open, the booking completes.
- **Payout queue.** `/admin/payouts`: Due, On hold, Not yet due, Paid. Tick and "Mark as paid" in bulk (`release_payouts`). While a dispute is open, the undisputed part can be released; the held part follows the decision. In `split_at_payment` mode Paystack has already settled the caregiver's share, so this records it; in `hold_and_release` it will send the release to the escrow partner (not connected yet, so it refuses).
- **Ratings.** After completion the family gives 1 to 5 stars and a short comment, once (`submit_review`). The caregiver sees ratings without the family's name on `/caregiver/earnings`; coordinators can hide a review, which also removes it from the caregiver's rating used in matching.
- **Earnings.** `/caregiver/earnings`: per booking the care price, commission, their pay, payout status and date, plus totals.
- **Tests.** `supabase/tests/after_shift.test.sql` (32) and `nairaToKobo` in `src/lib/money.test.ts`.

## Notifications (build step 10)

- **Outbox.** Database triggers queue a row in `notifications` for each person and channel when something happens, with a dedupe key so nothing goes twice. Events:
  - application received; approved; new offer;
  - caregivers ready to choose; no match;
  - booking confirmed (both sides, the family's with receipt details);
  - reminders 24 hours and 2 hours before each visit;
  - check-in and check-out (family and care circle members who asked for updates; the last check-out says how long they have to raise an issue);
  - payout released (each part); issue raised (coordinators by email, and the caregiver); issue decided;
  - cancellation; refund sent;
  - welcome (once the email is confirmed, or after `/welcome` for Google accounts);
  - caregivers: moved to interview, not approved, paused, document rejected (with the coordinator's note), document expiring within 30 days, application left unfinished (one reminder), a later service approved or declined, a strike, removed from a booking;
  - families: request received, caregiver replaced, review request after completion, care circle member joined or left, care circle invitation;
  - coordinators: new application, new request, payment flag.
  Email-only for the informational ones; texts are kept for time-sensitive events. Incidents and emergencies are not queued: step 8 sends those at once. Sign-in emails are not queued either: the Send Email hook (`/api/auth/send-email`) sends them at once.
- **Words.** Every message is in `src/lib/notify/templates/` (one file per audience, `index.ts` lists them all). Each has a subject, an email body and a text of at most 300 characters. Texts carry no notes, descriptions, health details or addresses.
- **Sending.** `src/lib/notify/outbox.ts` claims queued rows, renders and sends them (Resend for email, the SMS interface for texts), and records the result. A provider error is retried twice; "not set up", unknown templates and reminders whose time has passed are not. It runs:
  - right after each action and webhook;
  - every 5 minutes from Supabase `pg_cron`, which calls `/api/cron/notify` and also queues the reminders;
  - once a day from the Vercel cron, as a fallback; it also queues the daily notices (`enqueue_daily_notices()`).
- **Scheduler token.** pg_cron sends `CRON_SECRET` from Supabase Vault (`lk_cron_secret`). The daily job copies it there, so it is never in a migration. The daily job's response includes `scheduler` (`scheduled`, `secret_set`, queued and failed counts).
- **Texts** go only when `SMS_PROVIDER` is set; until then they are recorded as "SMS is not set up".
- **Tests.** `supabase/tests/notifications.test.sql`, `supabase/tests/accounts_and_notices.test.sql`, `src/lib/notify/templates.test.ts`, `src/lib/notify/templates/auth.test.ts` and `src/app/api/auth/send-email/route.test.ts`.

## Admin console (build step 11)

- **Bookings** (`/admin/bookings`): by status, filtered by start date (West Africa Time), area and service. The counts follow the filters. On a booking that has not started, a coordinator can **replace the caregiver**: candidates come from matching, so they offer the service, cover the area and are free for every visit. The old offer closes, the new caregiver gets an offer, the payout moves to them, and the first caregiver can get a reliability strike (enough strikes suspends them). If the family already paid in split mode, a `replacement_after_split` money flag is raised, because Paystack settles the first caregiver's share to their subaccount.
- **Issues** (`/admin/issues`): every emergency, incident, complaint and dispute, filtered by state, type, severity and owner. Each issue has an owner (a coordinator or admin), a severity, "being investigated", and notes that are added with the time and name and never rewritten. A closed issue takes notes only. Coordinators can log an issue reported by phone from the booking page; a complaint or dispute in the review window moves the booking to "problem raised".
- **Settings** (`/admin/settings`, admins only): commission, fees, minimum hours, notice, offer and review windows, cancellation rules, matching weights, reliability, contact numbers, document limits, the rate card (services and packages) and service areas. Values are shown as percent, naira and MB and stored as basis points, kobo and bytes (`src/lib/admin/settings.ts`). The database checks each value again (`private.validate_setting`), refuses switching on hold and release, and the migration stops if a stored value breaks a rule. Changes apply to new quotes; bookings keep their price.
- **Audit log** (`/admin/audit`, admins only): every change to people, money, bookings and settings, filtered by what, who and date, 50 a page, with the fields that changed.
- **Tests.** `supabase/tests/admin_console.test.sql` (37), `src/lib/admin/settings.test.ts`, `src/lib/admin/audit.test.ts`.

## Public site (build step 12)

- Pages in `src/app/(site)`: home, services and prices, how it works, safety, for caregivers, questions, about, and now `/terms`, `/privacy` and `/cookies` (shared layout in `src/components/site/legal.tsx`, linked from the footer and the sign-up form).
- Every price, fee, minimum, notice time, review window, cancellation rule, direct-hire fee and the emergency number comes from the settings, services and packages tables (`src/lib/public/rates.ts`). Pages rebuild at most every 10 minutes, and at once after an admin saves a setting. What the site says happens to disputed pay follows `payment_mode`: it promises a hold only in hold-and-release mode. The caregiver agreement's cancellation sentence is built from the live rules too.
- Titles, descriptions, canonical addresses and social previews: `pageMetadata()` in `src/lib/site/metadata.ts`, and a generated 1200 x 630 image per page (`opengraph-image.tsx`, drawn by `src/lib/site/og-image.tsx` with the brand fonts in `src/assets/fonts`). The home page and signed-in pages use `src/app/opengraph-image.tsx`. The home page also carries schema.org organisation data (no ratings).
- Cookies: only essential ones (sign-in and the 30-day inactivity sign-out). Visit counts use Plausible, which is cookieless, on public pages only and only when `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` is set; the cookie notice changes to match.
- Retention: the daily job deletes the documents and photo of caregiver applicants rejected more than 6 months ago, files first and then records (`retention_due_files`, `forget_documents`, service role only, audited). Tests: `supabase/tests/retention.test.sql` (8).
- Company name, CAC number and address in `src/content/company.ts` appear in the footer, terms and privacy notice once filled in.

## Hardening (build step 13)

- **Rate limits** (`src/lib/security/rate-limit.ts`, counted in the database by `rate_limit_hit`, service role only, hashed keys): log-in 20 per 15 minutes per IP and 8 per email; sign-up 5 an hour per IP; password reset 5 an hour per IP and 3 per email; new password 5 an hour; phone codes 3 per 10 minutes and 10 a day; staff two-step codes 5 per 5 minutes. Supabase's own limits count our server as one visitor, so these are the ones that matter. If the database cannot be reached, attempts go through rather than locking everyone out. The daily job clears old counters.
- **Bot protection** on sign-up, log-in and password reset: a hidden trap field, and Cloudflare Turnstile when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set. To switch Turnstile on: (1) create a Turnstile widget for lovingkeepers.com in Cloudflare; (2) add the site key to Vercel as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and redeploy; (3) only then, in Supabase > Authentication > Attack Protection, enable CAPTCHA with Turnstile and the secret key. In the other order, nobody can log in.
- **Security headers** (`next.config.ts`): HSTS, no framing, nosniff, referrer policy, and geolocation for this site only.
- **Sentry** errors only (no tracing, replays or personal data): set `NEXT_PUBLIC_SENTRY_DSN` in Vercel. Reports are scrubbed in `src/lib/monitoring/scrub.ts` (no cookies, bodies, query strings or IP addresses). With `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` also set, source maps are uploaded at build.
- **Data requests** (`/admin/people`, admins only): find a person, download everything held about them as JSON, or remove their details (files deleted and sign-in closed; booking and payment records kept for 6 years without their details). Both are in the audit log. Refused while they have unfinished bookings or unsettled pay.
- **Backups**: `scripts/backup-restore-check.sh` dumps the live database, restores it into a throwaway Postgres and compares every table's row count, then deletes the dump. Needs `SUPABASE_DB_URL` in `.env.local` and PostgreSQL 17 client tools. Supabase's own daily backups and point-in-time recovery need the Pro plan and the PITR add-on.
- **End-to-end tests** (`pnpm build && pnpm e2e`, Playwright with installed Chrome): every public page at 360 px, 390 px and desktop (loads, one h1, no sideways scroll, sized images, no console errors, axe WCAG 2.2 AA), the 404, sign-in redirects, the bot trap and headers. `e2e/booking-journey.spec.ts` runs the full journey (family books 5 hours, coordinator shortlists with two-step sign-in, family pays ₦10,300 on Paystack's test checkout, webhook confirms, caregiver accepts and sees ₦8,000) when `.env.local` has `SUPABASE_SERVICE_ROLE_KEY` and a Paystack `sk_test_` key; it removes what it creates. `E2E_BASE_URL` points it at a deployed site.
- **Tests.** `supabase/tests/hardening.test.sql` (19), `src/lib/security/rate-limit.test.ts`, `src/lib/monitoring/scrub.test.ts`.

## Look and photos (December 2026)

- Backgrounds are neutral cool greys (`--bg`, `--mist`, `--line` in `globals.css`); teal is for the main button and the signature curve only. The safety band is ink.
- Stock photos from Pexels are in `src/assets/photos/` with `CREDITS.md`. They illustrate; replace them with our own photos (with written consent) when we have them.
- Custom icons in `src/components/brand/care-icons.tsx` (same stroke weight as lucide). `PersonAvatar` shows a photo or initials held in the brand curve.

## Home page and brand

- Public pages live in `src/app/(site)`: home `/`, `/services` (every service in detail, packages, fees, cancellation and a price estimator), `/how-it-works`, `/safety`, `/for-caregivers` (earnings tables), `/faq` and `/about`. The home page summarises each and links to it. `sitemap.xml` and `robots.txt` are generated.
- Shared page blocks are in `src/components/site/blocks.tsx`; service details (what's included and not) in `src/content/services.ts`; questions and answers in `src/content/faq.tsx`.
- The price estimator works out estimates in the browser from the live rate card. The amount a family pays is always calculated again on the server when they book.
- Terms, privacy and cookie pages are still to come, once the legal text is ready.
- Every price, fee, percentage, minimum and cancellation rule on the page is read from the `services`, `packages` and `settings` tables (`src/lib/public/rates.ts`). The page is cached and rebuilt in the background at most every 10 minutes, so a change in the database shows within 10 minutes. If the database can't be reached, the page leaves prices out rather than show old ones.
- The "Who needs care?" panel at the top groups services by who the care is for, with live hourly prices and the total for the minimum booking including the fee.
- Company and contact details for the footer (CAC number, address, phone, WhatsApp, email, social links) are in `src/content/company.ts`. Anything left empty is not shown.
- Logo files and usage are in `public/brand/README.md`. Favicons, the app icon and the social preview image are in `src/app`.
