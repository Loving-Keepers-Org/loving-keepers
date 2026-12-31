import type { MetadataRoute } from "next"

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
const PAGES = ["", "/services", "/pricing", "/build-your-care", "/custom-placement", "/how-it-works", "/safety", "/for-caregivers", "/join", "/faq", "/about", "/contact", "/terms", "/privacy", "/cookies"]

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE}${p}`, changeFrequency: "weekly", priority: p === "" ? 1 : ["/terms", "/privacy", "/cookies"].includes(p) ? 0.3 : 0.7 }))
}
