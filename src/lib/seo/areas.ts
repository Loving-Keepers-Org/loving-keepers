import "server-only"
import { cache } from "react"
import { slugify } from "@/lib/blog/content"
import { createPublicClient } from "@/lib/supabase/public"

// The LGAs open to families, for the "care in" pages. Only open places get pages: a page for a place
// we don't serve would mislead people.

export type OpenLga = { id: string; name: string; state: string; slug: string; stateSlug: string }
export type OpenState = { state: string; slug: string; lgas: OpenLga[] }

export const getOpenStates = cache(async (): Promise<OpenState[]> => {
  const db = createPublicClient()
  if (!db) return []
  const { data } = await db.from("service_areas").select("id, name, state").eq("active", true).order("state").order("name")
  const byState = new Map<string, OpenState>()
  for (const a of data ?? []) {
    if (!a.state) continue
    const stateSlug = slugify(a.state)
    let s = byState.get(a.state)
    if (!s) byState.set(a.state, (s = { state: a.state, slug: stateSlug, lgas: [] }))
    s.lgas.push({ id: a.id, name: a.name, state: a.state, slug: slugify(a.name), stateSlug })
  }
  return [...byState.values()]
})

export async function findOpenState(slug: string): Promise<OpenState | undefined> {
  return (await getOpenStates()).find((s) => s.slug === slug)
}

export function lgaPath(l: Pick<OpenLga, "stateSlug" | "slug">) {
  return `/care-in/${l.stateSlug}/${l.slug}`
}

/** "Eti-Osa, Ikeja, Lagos Mainland and Surulere" */
export function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

/** "Lagos State", "FCT Abuja". */
export function stateLabel(state: string): string {
  return /fct|abuja|state$/i.test(state) ? state : `${state} State`
}
