import type { Instrumentation } from "next"
import { SENTRY_DSN, sentryOptions } from "@/lib/monitoring/scrub"

// Server and edge error reporting to Sentry, only when NEXT_PUBLIC_SENTRY_DSN is set.
export async function register() {
  if (!SENTRY_DSN) return
  const Sentry = await import("@sentry/nextjs")
  Sentry.init(sentryOptions)
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!SENTRY_DSN) return
  const Sentry = await import("@sentry/nextjs")
  Sentry.captureRequestError(...args)
}
