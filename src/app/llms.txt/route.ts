import { getLivePosts } from "@/lib/blog/data"
import { getPublicRates } from "@/lib/public/rates"
import { getOpenStates } from "@/lib/seo/areas"
import { SITE_URL } from "@/lib/seo/json-ld"
import { buildLlmsTxt } from "@/lib/seo/llms"

// /llms.txt: the short summary of the site for AI assistants.
export const revalidate = 3600

export async function GET() {
  const [rates, states, posts] = await Promise.all([getPublicRates(), getOpenStates(), getLivePosts()])
  const body = buildLlmsTxt({ site: SITE_URL, rates, states, posts })
  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600" } })
}
