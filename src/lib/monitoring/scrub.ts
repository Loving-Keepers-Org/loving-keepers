import type { ErrorEvent } from "@sentry/nextjs"

// What leaves for Sentry. Requests here can carry health notes, addresses, reset codes and session
// cookies, so an error report keeps only the page path, the error and the stack.
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    const url = event.request.url?.split("?")[0]?.split("#")[0]
    event.request = { method: event.request.method, url }
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : undefined
  delete event.extra
  event.breadcrumbs = event.breadcrumbs?.map((b) => {
    const data = b.data && typeof b.data.url === "string" ? { ...b.data, url: b.data.url.split("?")[0] } : b.data
    return { ...b, data }
  })
  return event
}

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || ""
export const SENTRY_ENVIRONMENT = process.env.VERCEL_ENV ?? process.env.NODE_ENV

/** Options shared by the browser, server and edge set-ups. Errors only: no tracing, replays or PII. */
export const sentryOptions = {
  dsn: SENTRY_DSN,
  environment: SENTRY_ENVIRONMENT,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: scrubEvent,
}
