import { safeNextPath } from "./roles"
import { siteUrl } from "./config"

// Links in sign-in emails. They open /auth/callback with Supabase's token hash, which works on any
// device (unlike a code exchange, which needs the browser the person signed up in).

// The `type` our /auth/callback passes to verifyOtp for each action that has a link.
const VERIFY_TYPE: Record<string, string> = {
  signup: "signup",
  invite: "invite",
  magiclink: "magiclink",
  recovery: "recovery",
  email_change: "email_change",
  email: "email",
}
const DEFAULT_NEXT: Record<string, string> = { recovery: "/reset-password" }

/**
 * The site the link should open on. Supabase has already checked redirect_to against its list of
 * allowed addresses; we still accept only https (or this machine, for development).
 */
export function linkOrigin(redirectTo?: string, siteUrlFromHook?: string): string {
  for (const candidate of [redirectTo, siteUrlFromHook]) {
    try {
      if (!candidate) continue
      const u = new URL(candidate)
      if (u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1") return u.origin
    } catch {
      // not a URL: try the next one
    }
  }
  return new URL(siteUrl()).origin
}

/** The page to land on after the link: the one the app asked for, else a sensible default. */
export function nextPath(action: string, redirectTo?: string): string {
  try {
    const asked = redirectTo ? safeNextPath(new URL(redirectTo).searchParams.get("next")) : null
    if (asked) return asked
  } catch {
    // no usable redirect_to
  }
  return DEFAULT_NEXT[action] ?? "/dashboard"
}

export function callbackLink(origin: string, tokenHash: string, action: string, next: string): string {
  const q = new URLSearchParams({ token_hash: tokenHash, type: VERIFY_TYPE[action], next })
  return `${origin}/auth/callback?${q.toString()}`
}

/** Whether this kind of email carries a link. */
export function hasLink(action: string): boolean {
  return action in VERIFY_TYPE
}
