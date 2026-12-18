// Address suggestions: shapes Geoapify's answer into what the booking form needs, and finds which
// of our service areas an address falls in. Pure functions, so they are easy to test.

export type AddressSuggestion = {
  id: string
  /** Street line, e.g. "12 Admiralty Way". */
  line1: string
  /** The rest, e.g. "Lekki Phase 1, Lagos". */
  line2: string
  /** What goes in the address box when chosen. */
  text: string
  lat: number
  lng: number
  /** Our service area it falls in, if any. */
  areaId: string | null
}

export type ServiceArea = { id: string; centre_lat: number | null; centre_lng: number | null; radius_km: number | null }

/** Lagos State, roughly: suggestions are kept inside it and saved positions must be. */
export const LAGOS = { minLat: 6.35, maxLat: 6.75, minLng: 2.7, maxLng: 4.35 }

export function inLagos(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= LAGOS.minLat &&
    lat <= LAGOS.maxLat &&
    lng >= LAGOS.minLng &&
    lng <= LAGOS.maxLng
  )
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180
  const dLat = r(bLat - aLat)
  const dLng = r(bLng - aLng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

/** The nearest service area whose circle the point is inside, or null. */
export function areaFor(lat: number, lng: number, areas: ServiceArea[]): string | null {
  let best: { id: string; d: number } | null = null
  for (const a of areas) {
    if (a.centre_lat == null || a.centre_lng == null || a.radius_km == null) continue
    const d = distanceKm(lat, lng, a.centre_lat, a.centre_lng)
    if (d <= a.radius_km && (!best || d < best.d)) best = { id: a.id, d }
  }
  return best?.id ?? null
}

type GeoapifyResult = {
  place_id?: string
  formatted?: string
  address_line1?: string
  address_line2?: string
  lat?: number
  lon?: number
  country_code?: string
}

/** Geoapify's results, cleaned: Lagos only, no duplicates, "Nigeria" dropped from the end. */
export function toSuggestions(results: GeoapifyResult[], areas: ServiceArea[]): AddressSuggestion[] {
  const seen = new Set<string>()
  const out: AddressSuggestion[] = []
  for (const r of results) {
    if (!inLagos(r.lat, r.lon) || (r.country_code && r.country_code !== "ng")) continue
    const line1 = (r.address_line1 ?? r.formatted ?? "").trim()
    const line2 = (r.address_line2 ?? "").replace(/,?\s*Nigeria$/i, "").trim()
    if (!line1) continue
    const text = line2 ? `${line1}, ${line2}` : line1
    if (seen.has(text)) continue
    seen.add(text)
    out.push({ id: r.place_id ?? text, line1, line2, text, lat: r.lat!, lng: r.lon!, areaId: areaFor(r.lat!, r.lon!, areas) })
  }
  return out
}
