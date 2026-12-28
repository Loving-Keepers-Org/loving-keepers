// Area readiness for /admin/areas: where caregivers and families are, state by state, and which areas
// are ready to open to families. An area opens in two steps: it recruits caregivers first (they can
// apply for it), and opens to families once enough of them are approved.

export type AreaLite = { id: string; name: string; city: string; state: string | null; active: boolean; recruiting: boolean; lat: number; lng: number; radiusKm: number }
export type CaregiverLite = { status: string; homeAreaId: string | null }
export type CaregiverWaitlistLite = { state: string; area: string; status: string }
export type FamilyLite = { id: string; state: string; area: string; lat: number | null; lng: number | null; status: string }

export type AreaReadiness = {
  area: AreaLite
  approved: number
  applying: number
  stage: "open" | "recruiting" | "closed"
  /** Recruiting, with enough approved caregivers to open. */
  ready: boolean
  /** Open, but with fewer approved caregivers than an area should have. */
  thin: boolean
}

export type StateReadiness = {
  state: string
  status: "ready" | "recruiting" | "interest" | "open"
  areas: AreaReadiness[]
  caregiversWaiting: number
  familiesWaiting: number
  /** The towns people named most, most named first. */
  towns: string[]
}

const APPLYING = new Set(["applied", "checks", "interview"])
const ORDER: Record<StateReadiness["status"], number> = { ready: 0, recruiting: 1, interest: 2, open: 3 }

export function areaReadiness(input: {
  areas: AreaLite[]
  caregivers: CaregiverLite[]
  caregiverWaitlist: CaregiverWaitlistLite[]
  families: FamilyLite[]
  threshold: number
}): StateReadiness[] {
  const { threshold } = input
  const byState = new Map<string, StateReadiness & { townCount: Map<string, number> }>()
  const get = (state: string) => {
    let s = byState.get(state)
    if (!s) {
      s = { state, status: "interest", areas: [], caregiversWaiting: 0, familiesWaiting: 0, towns: [], townCount: new Map() }
      byState.set(state, s)
    }
    return s
  }
  const town = (s: ReturnType<typeof get>, name: string) => {
    const key = name.trim().replace(/\s+/g, " ")
    const found = [...s.townCount.keys()].find((k) => k.toLowerCase() === key.toLowerCase()) ?? key
    s.townCount.set(found, (s.townCount.get(found) ?? 0) + 1)
  }

  for (const area of input.areas) {
    if (!area.active && !area.recruiting) continue
    const mine = input.caregivers.filter((c) => c.homeAreaId === area.id)
    const approved = mine.filter((c) => c.status === "approved").length
    const applying = mine.filter((c) => APPLYING.has(c.status)).length
    const stage = area.active ? "open" : "recruiting"
    get(area.state ?? area.city).areas.push({
      area,
      approved,
      applying,
      stage,
      ready: stage === "recruiting" && approved >= threshold,
      thin: stage === "open" && approved < threshold,
    })
  }
  for (const w of input.caregiverWaitlist) {
    if (w.status === "not_suitable") continue
    const s = get(w.state)
    s.caregiversWaiting++
    town(s, w.area)
  }
  for (const f of input.families) {
    if (f.status !== "waiting") continue
    const s = get(f.state)
    s.familiesWaiting++
    town(s, f.area)
  }

  const out: StateReadiness[] = []
  for (const s of byState.values()) {
    const status: StateReadiness["status"] = s.areas.some((a) => a.ready)
      ? "ready"
      : s.areas.some((a) => a.stage === "recruiting")
        ? "recruiting"
        : s.areas.some((a) => a.stage === "open")
          ? "open"
          : "interest"
    const towns = [...s.townCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
    out.push({ state: s.state, status, areas: s.areas, caregiversWaiting: s.caregiversWaiting, familiesWaiting: s.familiesWaiting, towns })
  }
  return out.sort(
    (a, b) => ORDER[a.status] - ORDER[b.status] || b.familiesWaiting + b.caregiversWaiting - (a.familiesWaiting + a.caregiversWaiting) || a.state.localeCompare(b.state),
  )
}

/** Kilometres between two points. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(bLat - aLat)
  const dLng = rad(bLng - aLng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Whether a waiting family is probably covered by an area: inside its circle when we know where they
 * are, else when the town they typed names the area or its city. Staff confirm before emailing.
 */
export function familyLikelyCovered(f: FamilyLite, area: AreaLite): boolean {
  if (f.state !== (area.state ?? area.city)) return false
  if (f.lat !== null && f.lng !== null) return distanceKm(f.lat, f.lng, area.lat, area.lng) <= area.radiusKm
  const typed = f.area.toLowerCase()
  return [area.name, area.city].some((n) => n && n.toLowerCase().split(/\s+and\s+|,\s*/).some((part) => part.length > 2 && typed.includes(part.trim())))
}
