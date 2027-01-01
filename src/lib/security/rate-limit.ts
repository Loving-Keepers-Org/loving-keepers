import "server-only"
import { createHash } from "node:crypto"
import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/admin"

// Limits on sign-in, sign-up, password reset and one-time codes. Supabase Auth has its own limits, but
// they count per IP address and every request here comes from our servers, so they cannot tell one
// visitor from another. These count per visitor IP and per account, in the database (rate_limit_hit),
// so they hold across server instances. Only hashes are stored.

type Rule = { limit: number; windowSeconds: number }
const MIN = 60
const HOUR = 60 * MIN

export const LIMITS = {
  logInIp: { limit: 20, windowSeconds: 15 * MIN },
  logInEmail: { limit: 8, windowSeconds: 15 * MIN },
  signUpIp: { limit: 5, windowSeconds: HOUR },
  resetIp: { limit: 5, windowSeconds: HOUR },
  resetEmail: { limit: 3, windowSeconds: HOUR },
  newPasswordUser: { limit: 5, windowSeconds: HOUR },
  emailChangeUser: { limit: 3, windowSeconds: HOUR },
  phoneCodeUser: { limit: 3, windowSeconds: 10 * MIN },
  phoneCodeUserDay: { limit: 10, windowSeconds: 24 * HOUR },
  phoneVerifyUser: { limit: 6, windowSeconds: 10 * MIN },
  twoStepUser: { limit: 5, windowSeconds: 5 * MIN },
  // Address suggestions while typing (one request a pause in typing); keeps our Geoapify allowance safe.
  addressIp: { limit: 150, windowSeconds: 15 * MIN },
  // Support chat messages: plenty for a real conversation, not enough to flood the inbox.
  supportIp: { limit: 40, windowSeconds: 15 * MIN },
  supportVisitor: { limit: 20, windowSeconds: 10 * MIN },
  supportStartIp: { limit: 6, windowSeconds: HOUR },
  // Caregiver waitlist sign-ups (/join): a shared phone or office network may send a few.
  waitlistIp: { limit: 10, windowSeconds: HOUR },
  // Families asking to hear when we cover their area (from /book).
  careWaitlistIp: { limit: 10, windowSeconds: HOUR },
} satisfies Record<string, Rule>

export type LimitName = keyof typeof LIMITS
export type LimitCheck = { name: LimitName; key: string }

export function hashKey(name: string, value: string): string {
  return createHash("sha256").update(`${name}:${value.trim().toLowerCase()}`).digest("hex")
}

/** The visitor's address as Vercel reports it (Vercel sets x-forwarded-for itself; clients cannot forge it). */
export async function clientIp(): Promise<string> {
  const h = await headers()
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown"
}

export function waitMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`
}

let warned = false

/**
 * Counts one attempt against each check. Returns the wait in seconds if any limit is passed, else null.
 * If the database cannot be reached the attempt is let through (Supabase's own limits still apply),
 * so an outage never locks everyone out.
 */
export async function overLimit(checks: LimitCheck[]): Promise<number | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    if (!warned) console.warn("Rate limits are off: SUPABASE_SERVICE_ROLE_KEY is not set")
    warned = true
    return null
  }
  try {
    const db = createAdminClient()
    const results = await Promise.all(
      checks.map(async ({ name, key }) => {
        const rule = LIMITS[name]
        const { data, error } = await db
          .rpc("rate_limit_hit", { p_bucket: name, p_key_hash: hashKey(name, key), p_limit: rule.limit, p_window_seconds: rule.windowSeconds })
          .single()
        if (error || !data) throw new Error(error?.message ?? "no answer")
        return data.allowed ? 0 : data.retry_after_seconds
      }),
    )
    const wait = Math.max(0, ...results)
    return wait > 0 ? wait : null
  } catch (e) {
    console.error("Rate limit check failed", e instanceof Error ? e.message : e)
    return null
  }
}
