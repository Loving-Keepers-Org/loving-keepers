import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import type { Stage } from "./pipeline"

// Data for the caregiver review screen: the queue on the left and one applicant's checklist on the right.

export type QueueFilter = "waiting" | "approved" | "suspended" | "rejected" | "draft"
export const QUEUE_FILTERS: { key: QueueFilter; label: string }[] = [
  { key: "waiting", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "suspended", label: "Suspended" },
  { key: "rejected", label: "Rejected" },
  { key: "draft", label: "Not sent" },
]
const WAITING: Stage[] = ["applied", "checks", "interview"]
/** Checklist items that come from the review itself; "service_approved" is decided when approving. */
export const CHECK_ITEMS = ["id_document_verified", "caregiver_certificate_verified", "bls_certificate_verified", "id_check", "address_check", "reference_check", "interview", "practical"] as const

export type QueueRow = { id: string; name: string; area: string | null; status: Stage; since: string; done: number | null; total: number }

export const queueCounts = cache(async (): Promise<Record<QueueFilter, number>> => {
  const db = await createClient()
  const { data } = await db.from("caregivers").select("status, application_submitted_at")
  const c: Record<QueueFilter, number> = { waiting: 0, approved: 0, suspended: 0, rejected: 0, draft: 0 }
  for (const r of data ?? []) {
    if (!r.application_submitted_at) c.draft++
    else if (WAITING.includes(r.status)) c.waiting++
    else if (r.status === "approved" || r.status === "suspended" || r.status === "rejected") c[r.status]++
  }
  return c
})

/** The people in one list, oldest application first for the waiting list, newest first otherwise. */
export const loadQueue = cache(async (filter: QueueFilter): Promise<QueueRow[]> => {
  const db = await createClient()
  let q = db.from("caregivers").select("id, status, application_submitted_at, created_at, updated_at, profiles(full_name), service_areas(name)").limit(filter === "waiting" ? 200 : 1000)
  if (filter === "draft") q = q.is("application_submitted_at", null).order("created_at", { ascending: false })
  else {
    q = q.not("application_submitted_at", "is", null)
    q = filter === "waiting" ? q.in("status", WAITING).order("application_submitted_at", { ascending: true }) : q.eq("status", filter).order("updated_at", { ascending: false })
  }
  const { data } = await q
  const rows = data ?? []
  const progress = new Map<string, number>()
  if (filter === "waiting") {
    const lists = await Promise.all(rows.map((r) => db.rpc("caregiver_checklist", { p_caregiver_id: r.id }).then((res) => [r.id, res.data] as const)))
    for (const [id, items] of lists) progress.set(id, (items ?? []).filter((i) => i.done && (CHECK_ITEMS as readonly string[]).includes(i.item)).length)
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.profiles?.full_name || "No name yet",
    area: r.service_areas?.name ?? null,
    status: r.status as Stage,
    since: r.application_submitted_at ?? r.created_at,
    done: progress.get(r.id) ?? null,
    total: CHECK_ITEMS.length,
  }))
})

/** Which list an applicant belongs in. */
export function filterFor(status: Stage, submitted: boolean): QueueFilter {
  if (!submitted) return "draft"
  return WAITING.includes(status) ? "waiting" : (status as QueueFilter)
}

export async function loadApplicant(id: string) {
  const db = await createClient()
  const { data: cg } = await db
    .from("caregivers")
    .select("*, profiles(full_name, phone, email, phone_verified), service_areas(name)")
    .eq("id", id)
    .maybeSingle()
  if (!cg) return null
  const [docs, refs, checks, services, slots, events, consent, checklist, interview] = await Promise.all([
    db.from("caregiver_documents").select("*").eq("caregiver_id", id).order("created_at", { ascending: false }),
    db.from("caregiver_references").select("*").eq("caregiver_id", id).order("created_at"),
    db.from("caregiver_checks").select("*, profiles:checked_by(full_name)").eq("caregiver_id", id).order("created_at", { ascending: false }),
    db.from("caregiver_services").select("*").eq("caregiver_id", id).order("created_at"),
    db.from("availability").select("weekday, start_time, end_time").eq("caregiver_id", id).order("start_time"),
    db.from("caregiver_status_events").select("*, profiles:actor_id(full_name)").eq("caregiver_id", id).order("created_at", { ascending: false }),
    db
      .from("consents")
      .select("given_at, wording_version")
      .eq("profile_id", cg.profile_id)
      .eq("subject", "background_checks")
      .is("withdrawn_at", null)
      .order("given_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    cg.application_submitted_at ? db.rpc("caregiver_checklist", { p_caregiver_id: id }) : Promise.resolve({ data: [] as { stage: Stage; item: string; done: boolean }[] }),
    db.from("caregiver_interviews").select("id, starts_at, mode, place, details").eq("caregiver_id", id).eq("status", "scheduled").maybeSingle(),
  ])
  const photoUrl = cg.photo_path ? (await db.storage.from("caregiver-photos").createSignedUrl(cg.photo_path, 600)).data?.signedUrl ?? null : null
  return {
    cg,
    photoUrl,
    docs: docs.data ?? [],
    refs: refs.data ?? [],
    checks: checks.data ?? [],
    services: services.data ?? [],
    slots: slots.data ?? [],
    events: events.data ?? [],
    consent: consent.data,
    checklist: checklist.data ?? [],
    interview: interview.data,
  }
}
export type Applicant = NonNullable<Awaited<ReturnType<typeof loadApplicant>>>
