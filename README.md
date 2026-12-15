# Loving Keepers

Web app for booking vetted, independent caregivers in Lagos: public site, family portal, caregiver portal and admin console. The PRD is the source of truth for scope and business rules.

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
