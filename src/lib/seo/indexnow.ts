import { SITE_URL } from "@/lib/seo/json-ld"

// IndexNow tells Bing (which also feeds ChatGPT search and Copilot), Yandex, Seznam, Naver and
// others the moment a page is published, changed or removed, instead of waiting for a crawl.
// The key is public by design: search engines check it against /<key>.txt on this site.
export const INDEXNOW_KEY = "b463fc8985ebc730205f317dd0b44189"

/** Sends changed URLs. Production only; never throws, since a missed ping only delays a crawl. */
export async function pingIndexNow(paths: string[]): Promise<void> {
  if (process.env.VERCEL_ENV !== "production" || !paths.length) return
  const host = new URL(SITE_URL).host
  try {
    await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`, urlList: [...new Set(paths)].slice(0, 10000).map((p) => `${SITE_URL}${p}`) }),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // Ignored: search engines will still find the change through the sitemap.
  }
}
