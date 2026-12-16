import { SENTRY_DSN, sentryOptions } from "@/lib/monitoring/scrub"

// Browser error reporting. Loaded after the page is interactive, and only when a DSN is set, so it
// adds nothing to the first load of the page.
if (SENTRY_DSN) {
  const start = () =>
    import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions)).catch(() => {})
  if ("requestIdleCallback" in window) window.requestIdleCallback(start)
  else setTimeout(start, 2000)
}
