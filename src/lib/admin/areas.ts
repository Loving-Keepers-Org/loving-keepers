// What /admin/areas shows: the LGAs where something is happening (open, paused, caregivers living or
// applying there, families or caregivers waiting), grouped by state. An LGA opens to families by
// itself once `threshold` approved caregivers live there, unless an admin paused it.

export type LgaLite = { id: string; name: string; state: string; active: boolean; autoOpen: boolean; openedAt: string | null }
export type CaregiverLite = { status: string; homeAreaId: string | null }
export type CaregiverWaitlistLite = { state: string; area: string; status: string }
export type FamilyLite = { areaId: string | null; state: string; area: string; status: string }

export type LgaActivity = {
  area: LgaLite
  approved: number
  applying: number
  familiesWaiting: number
  caregiversWaiting: number
  /** Open to families; paused (closed, and won't open by itself); or closed until enough caregivers are approved. */
  stage: "open" | "paused" | "closed"
  /** Open, with fewer approved caregivers than the threshold. */
  short: boolean
  /** Closed: approved caregivers still needed before it opens by itself. */
  toOpen: number
}

export type StateGroup = { state: string; lgas: LgaActivity[]; open: number; familiesWaiting: number; caregiversWaiting: number }

const APPLYING = new Set(["applied", "checks", "interview"])
const STAGE_ORDER: Record<LgaActivity["stage"], number> = { open: 0, closed: 1, paused: 2 }
const key = (state: string, name: string) => `${state}|${name.trim().toLowerCase()}`

export function lgaActivity(input: {
  areas: LgaLite[]
  caregivers: CaregiverLite[]
  caregiverWaitlist: CaregiverWaitlistLite[]
  families: FamilyLite[]
  threshold: number
}): StateGroup[] {
  const { threshold } = input
  const byKey = new Map(input.areas.map((a) => [key(a.state, a.name), a.id]))
  const count = (m: Map<string, number>, id: string | undefined | null) => id && m.set(id, (m.get(id) ?? 0) + 1)

  const approved = new Map<string, number>()
  const applying = new Map<string, number>()
  for (const c of input.caregivers) {
    if (c.status === "approved") count(approved, c.homeAreaId)
    else if (APPLYING.has(c.status)) count(applying, c.homeAreaId)
  }
  const families = new Map<string, number>()
  for (const f of input.families) if (f.status === "waiting") count(families, f.areaId ?? byKey.get(key(f.state, f.area)))
  const caregiversWaiting = new Map<string, number>()
  for (const w of input.caregiverWaitlist) if (w.status !== "not_suitable") count(caregiversWaiting, byKey.get(key(w.state, w.area)))

  const groups = new Map<string, StateGroup>()
  for (const area of input.areas) {
    const a = {
      approved: approved.get(area.id) ?? 0,
      applying: applying.get(area.id) ?? 0,
      familiesWaiting: families.get(area.id) ?? 0,
      caregiversWaiting: caregiversWaiting.get(area.id) ?? 0,
    }
    const stage: LgaActivity["stage"] = area.active ? "open" : area.autoOpen ? "closed" : "paused"
    if (stage === "closed" && !a.approved && !a.applying && !a.familiesWaiting && !a.caregiversWaiting) continue
    let g = groups.get(area.state)
    if (!g) groups.set(area.state, (g = { state: area.state, lgas: [], open: 0, familiesWaiting: 0, caregiversWaiting: 0 }))
    g.lgas.push({ area, ...a, stage, short: stage === "open" && a.approved < threshold, toOpen: stage === "open" ? 0 : Math.max(0, threshold - a.approved) })
    if (stage === "open") g.open++
    g.familiesWaiting += a.familiesWaiting
    g.caregiversWaiting += a.caregiversWaiting
  }
  for (const g of groups.values()) g.lgas.sort((x, y) => STAGE_ORDER[x.stage] - STAGE_ORDER[y.stage] || x.area.name.localeCompare(y.area.name))
  return [...groups.values()].sort((x, y) => y.open - x.open || y.familiesWaiting + y.caregiversWaiting - (x.familiesWaiting + x.caregiversWaiting) || x.state.localeCompare(y.state))
}
