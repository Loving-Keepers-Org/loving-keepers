import { NextResponse, type NextRequest } from "next/server"
import { LAGOS, toSuggestions, type ServiceArea } from "@/lib/address/suggest"
import { clientIp, overLimit } from "@/lib/security/rate-limit"
import { createPublicClient } from "@/lib/supabase/public"

// Address suggestions for the booking form. The browser asks here and we ask Geoapify, so the API
// key stays on the server, results stay inside Lagos, and each visitor is rate limited.

export const dynamic = "force-dynamic"

let areaCache: { at: number; areas: ServiceArea[] } | null = null

async function serviceAreas(): Promise<ServiceArea[]> {
  if (areaCache && Date.now() - areaCache.at < 10 * 60_000) return areaCache.areas
  const { data } = (await createPublicClient()?.from("service_areas").select("id, centre_lat, centre_lng, radius_km").eq("active", true)) ?? {}
  areaCache = { at: Date.now(), areas: data ?? [] }
  return areaCache.areas
}

export async function GET(req: NextRequest) {
  const key = process.env.GEOAPIFY_API_KEY
  if (!key) return NextResponse.json({ enabled: false, suggestions: [] })

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120)
  if (q.length < 3) return NextResponse.json({ enabled: true, suggestions: [] })

  const wait = await overLimit([{ name: "addressIp", key: await clientIp() }])
  if (wait) return NextResponse.json({ enabled: true, suggestions: [], error: "busy" }, { status: 429, headers: { "Retry-After": String(wait) } })

  const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete")
  url.searchParams.set("text", q)
  url.searchParams.set("filter", `rect:${LAGOS.minLng},${LAGOS.minLat},${LAGOS.maxLng},${LAGOS.maxLat}`)
  url.searchParams.set("bias", "proximity:3.3792,6.5244")
  url.searchParams.set("lang", "en")
  url.searchParams.set("limit", "6")
  url.searchParams.set("format", "json")
  url.searchParams.set("apiKey", key)

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" })
    if (!res.ok) {
      console.error("Geoapify autocomplete failed", res.status)
      return NextResponse.json({ enabled: true, suggestions: [], error: "unavailable" }, { status: 502 })
    }
    const body = (await res.json()) as { results?: Parameters<typeof toSuggestions>[0] }
    const suggestions = toSuggestions(body.results ?? [], await serviceAreas())
    return NextResponse.json({ enabled: true, suggestions }, { headers: { "Cache-Control": "private, max-age=300" } })
  } catch (e) {
    console.error("Geoapify autocomplete error", e instanceof Error ? e.message : e)
    return NextResponse.json({ enabled: true, suggestions: [], error: "unavailable" }, { status: 502 })
  }
}
