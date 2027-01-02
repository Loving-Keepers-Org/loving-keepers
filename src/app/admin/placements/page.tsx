import type { Metadata } from "next"
import { Pager } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs } from "@/components/admin/list-ui"
import { ARRANGEMENT_LABEL, PLACEMENT_FILTERS, PLACEMENT_STALE_DAYS, PLACEMENT_STATUS_LABEL, placementStale } from "@/lib/admin/placements"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Placements | Loving Keepers admin" }

export default async function PlacementsPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { show, page } = await searchParams
  const filter = PLACEMENT_FILTERS.find((f) => f.key === show) ?? PLACEMENT_FILTERS[0]
  const pg = paging(page)

  const supabase = await createClient()
  const [{ data: rows, error, count: total }, ...counts] = await Promise.all([
    supabase
      .from("placement_enquiries")
      .select("id, full_name, assignment_location, caregiver_type, arrangements, caregivers_needed, status, status_changed_at, owner_id, created_at", { count: "exact" })
      .in("status", [...filter.statuses])
      .order("created_at", { ascending: filter.key === "open" })
      .order("id")
      .range(pg.from, pg.to),
    ...PLACEMENT_FILTERS.map((f) => supabase.from("placement_enquiries").select("id", { count: "exact", head: true }).in("status", [...f.statuses])),
  ])
  const ownerIds = [...new Set((rows ?? []).map((r) => r.owner_id).filter((x): x is string => !!x))]
  const { data: owners } = ownerIds.length ? await supabase.from("profiles").select("id, full_name").in("id", ownerIds) : { data: [] as { id: string; full_name: string }[] }
  const ownerName = new Map((owners ?? []).map((o) => [o.id, o.full_name]))

  return (
    <>
      <h1 className="text-3xl">Custom placements</h1>
      <p className="mt-2 max-w-prose">
        Enquiries from the custom placement form, from the first message to the end of follow-up. Reply to the family in the Inbox; record where
        each one stands here. Enquiries left with the team for more than {PLACEMENT_STALE_DAYS} days are flagged.
      </p>
      <div className="mt-6">
        <StatusTabs label="Placement status" tabs={PLACEMENT_FILTERS.map((f, i) => ({ href: `/admin/placements?show=${f.key}`, label: f.label, count: counts[i].count ?? 0, current: f.key === filter.key }))} />
      </div>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">Nothing here right now.</p>
      ) : (
        <div className="mt-6">
          <RowHead cols={COLS}>
            <span>Enquiry</span>
            <span>Details</span>
            <span>Status</span>
            <span>Owner</span>
            <span className="text-right">Sent</span>
          </RowHead>
          <RowList>
            {rows.map((e) => {
              const stale = placementStale(e.status, e.status_changed_at)
              return (
                <Row key={e.id} href={`/admin/placements/${e.id}`} cols={COLS}>
                  <span className="min-w-0">
                    <span className="block font-bold">{e.full_name}</span>
                    {e.caregiver_type && <span className="block text-muted-foreground">{e.caregiver_type}</span>}
                  </span>
                  <span className="min-w-0 text-muted-foreground">
                    {[e.assignment_location, e.arrangements.map((a) => ARRANGEMENT_LABEL[a] ?? a).join(", "), e.caregivers_needed > 1 ? `${e.caregivers_needed} caregivers` : ""].filter(Boolean).join(" · ")}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={stale ? "urgent" : "info"}>{PLACEMENT_STATUS_LABEL[e.status]}</Badge>
                    <span className="text-sm text-muted-foreground">since {lagosDate(e.status_changed_at)}</span>
                  </span>
                  <span className={e.owner_id ? "" : "text-muted-foreground"}>{e.owner_id ? (ownerName.get(e.owner_id) ?? "Assigned") : "Not assigned"}</span>
                  <span className="text-muted-foreground tabular-nums lg:text-right">{lagosDate(e.created_at)}</span>
                </Row>
              )
            })}
          </RowList>
          <Pager path="/admin/placements" params={{ show: filter.key }} page={pg.page} size={pg.size} total={total ?? 0} noun="enquiries" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_7rem]"
