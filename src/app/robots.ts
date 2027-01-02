import type { MetadataRoute } from "next"

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

// Public pages are open to every search engine and AI assistant; signed-in areas, auth screens and
// private links are closed to all of them.
const PRIVATE = ["/account", "/caregiver", "/admin", "/staff", "/dashboard", "/auth", "/api", "/verify-phone", "/reset-password", "/placement/pay"]

// Named so the welcome is explicit: search and answer engines, assistants fetching a page for a
// user, and the crawlers that teach models about the web (so assistants know Loving Keepers).
const AI_AGENTS = [
  "OAI-SearchBot", "ChatGPT-User", "GPTBot",
  "Claude-SearchBot", "Claude-User", "ClaudeBot",
  "PerplexityBot", "Perplexity-User",
  "Google-Extended", "GoogleOther",
  "Applebot", "Applebot-Extended",
  "bingbot", "DuckAssistBot", "YouBot", "MistralAI-User", "Meta-ExternalAgent", "Amazonbot", "cohere-ai", "CCBot",
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_AGENTS, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  }
}
