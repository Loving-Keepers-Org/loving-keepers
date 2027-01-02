import type { MetadataRoute } from "next"
import { SERVICE_SLUG } from "@/content/services"
import { getLivePosts, topicHref } from "@/lib/blog/data"
import { getPublicRates } from "@/lib/public/rates"
import { getOpenStates, lgaPath } from "@/lib/seo/areas"
import { SITE_URL } from "@/lib/seo/json-ld"

// Rebuilt every hour, so new areas, services and posts appear without a deploy.
export const revalidate = 3600

const PAGES = ["", "/services", "/pricing", "/build-your-care", "/custom-placement", "/how-it-works", "/safety", "/for-caregivers", "/join", "/faq", "/about", "/contact", "/care-in", "/blog", "/terms", "/privacy", "/cookies"]
const LEGAL = ["/terms", "/privacy", "/cookies"]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [states, rates, posts] = await Promise.all([getOpenStates(), getPublicRates(), getLivePosts()])
  const url = (p: string) => `${SITE_URL}${p}`
  const live = new Set(rates?.services.map((s) => s.code) ?? Object.keys(SERVICE_SLUG))
  const services = Object.entries(SERVICE_SLUG).filter(([code]) => live.has(code)).map(([, slug]) => slug)
  const topics = [...new Set(posts.flatMap((p) => p.tags.map(topicHref)))]

  return [
    ...PAGES.map((p) => ({ url: url(p), changeFrequency: "weekly" as const, priority: p === "" ? 1 : LEGAL.includes(p) ? 0.3 : 0.7 })),
    ...services.map((s) => ({ url: url(`/services/${s}`), changeFrequency: "weekly" as const, priority: 0.8 })),
    ...services.flatMap((s) => states.map((st) => ({ url: url(`/services/${s}/in/${st.slug}`), changeFrequency: "weekly" as const, priority: 0.6 }))),
    ...states.map((st) => ({ url: url(`/care-in/${st.slug}`), changeFrequency: "weekly" as const, priority: 0.7 })),
    ...states.flatMap((st) => st.lgas.map((l) => ({ url: url(lgaPath(l)), changeFrequency: "weekly" as const, priority: 0.6 }))),
    ...posts.map((p) => ({ url: url(`/blog/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...topics.map((t) => ({ url: url(t), changeFrequency: "weekly" as const, priority: 0.4 })),
  ]
}
