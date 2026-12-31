import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { ARRANGEMENT_LABEL, PLACEMENT_FILTERS, PLACEMENT_STALE_DAYS, PLACEMENT_STATUS_LABEL, placementStale } from "@/lib/admin/placements"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Placements | Loving Keepers admin" }

export default async function PlacementsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { show } = await searchParams
  const filter = PLACEMENT_FILTERS.find((f) => f.key === show) ?? PLACEMENT_FILTERS[0]

  const supabase = await createClient()
  const [{ data: rows, error }, ...counts] = await Promise.all([
    supabase
      .from("placement_enquiries")
      .select("id, full_name, assignment_location, caregiver_type, arrangements, caregivers_needed, status, status_changed_at, owner_id, created_at")
      .in("status", [...filter.statuses])
      .order("created_at", { ascending: filter.key === "open" })
      .limit(200),
    ...PLACEMENT_FILTERS.map((f) => supabase.from("placement_enquiries").select("id", { count: "exact", head: true }).in("status", [...f.statuses])),
  ])
  const ownerIds = [...new Set((rows ?? []).map((r) => r.owner_id).filter((x): x is string => !!x))]
  const { data: owners } = ownerIds.length ? await supabase.from("profiles").select("id, full_name").in("id", ownerIds) : { data: [] as { id: string; full_name: string }[] }
  const ownerName = new Map((owners ?? []).map((o) => [o.id, o.full_name]))

  return (
    <>
      <AdminNav current="placements" />
      <h1 className="text-3xl">Custom placements</h1>
      <p className="mt-2 max-w-prose">
        Enquiries from the custom placement form, from the first message to the end of follow-up. Reply to the family in the Inbox; record where
        each one stands here. Enquiries left with the team for more than {PLACEMENT_STALE_DAYS} days are flagged.
      </p>
      <nav aria-label="Placement status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {PLACEMENT_FILTERS.map((f, i) => (
            <li key={f.key}>
              <Link
                href={`/admin/placements?show=${f.key}`}
                aria-current={f.key === filter.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  f.key === filter.key ? "border-foreground bg-foreground text-background" : "border-input bg-surface hover:bg-mist",
                )}
              >
                {f.label}
                <span className="font-normal">({counts[i].count ?? 0})</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">Nothing here right now.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((e) => {
            const stale = placementStale(e.status, e.status_changed_at)
            return (
              <li key={e.id}>
                <Link
                  href={`/admin/placements/${e.id}`}
                  className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <span className="text-lg font-bold">
                    {e.full_name}
                    {e.caregiver_type ? `: ${e.caregiver_type}` : ""}
                  </span>
                  <span className="text-muted-foreground">
                    {[e.assignment_location, e.arrangements.map((a) => ARRANGEMENT_LABEL[a] ?? a).join(", "), e.caregivers_needed > 1 ? `${e.caregivers_needed} caregivers` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                    {` · sent ${lagosDate(e.created_at)}`}
                  </span>
                  <span>
                    <span className="font-bold">{PLACEMENT_STATUS_LABEL[e.status]}</span>
                    {` since ${lagosDate(e.status_changed_at)}`}
                    {e.owner_id ? ` · ${ownerName.get(e.owner_id) ?? "assigned"}` : " · not assigned"}
                    {stale && <span className="ml-2 rounded-full bg-destructive px-2.5 py-0.5 text-sm font-bold text-white">Needs attention</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
