// Visit counting with Plausible Analytics: cookieless and no personal data, so it needs no consent and
// keeps "only essential cookies" true. Off until NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set (e.g. lovingkeepers.com).
export function analyticsDomain(): string | null {
  const d = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN?.trim()
  return d && /^[a-z0-9.-]+$/i.test(d) ? d : null
}
