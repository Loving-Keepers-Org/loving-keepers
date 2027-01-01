// Account rules from the PRD "Accounts and sign-in" section.

/** Signed-in sessions end after this many days without a visit. */
export const SESSION_INACTIVITY_DAYS = 30

/** Cookie that records the last visit, read by the middleware. */
export const LAST_SEEN_COOKIE = "lk_last_seen"

/** Pages that need someone signed in. Role checks happen in each area's layout. */
export const SIGNED_IN_PATHS = ["/account", "/caregiver", "/admin", "/staff", "/verify-phone", "/reset-password", "/dashboard", "/welcome"]

/** The site's own address, used in email links. Preview deploys use their own branch URL. */
export function siteUrl(): string {
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL) {
    return `https://${process.env.VERCEL_BRANCH_URL}`
  }
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
}
