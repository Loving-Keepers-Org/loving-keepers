import type { MetadataRoute } from "next"

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

// Public pages are indexed; signed-in areas and auth screens are not.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/caregiver", "/admin", "/staff", "/dashboard", "/auth", "/api", "/verify-phone", "/reset-password"],
    },
    sitemap: `${SITE}/sitemap.xml`,
  }
}
