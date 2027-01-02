import type { Metadata } from "next"
import { Pager } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs } from "@/components/admin/list-ui"
import { CUSTOM_CARE_FILTERS, CUSTOM_CARE_STATUS_LABEL, arrangementLabel, durationLabel, recipientLabel } from "@/lib/admin/custom-care"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Custom care | Loving Keepers admin" }

export default async function CustomCarePage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { show, page } = await searchParams
  const filter = CUSTOM_CARE_FILTERS.find((f) => f.key === show) ?? CUSTOM_CARE_FILTERS[0]
  const pg = paging(page)

  const supabase = await createClient()
  const [{ data: rows, error, count: total }, ...counts] = await Promise.all([
    supabase
      .from("custom_care_requests")
      .select("id, full_name, recipient, location, arrangement, duration, services, abroad, status, status_changed_at, created_at", { count: "exact" })
      .in("status", [...filter.statuses])
      .order("created_at", { ascending: filter.key === "open" })
      .order("id")
      .range(pg.from, pg.to),
    ...CUSTOM_CARE_FILTERS.map((f) => supabase.from("custom_care_requests").select("id", { count: "exact", head: true }).in("status", [...f.statuses])),
  ])

  return (
    <>
      <h1 className="text-3xl">Custom care</h1>
      <p className="mt-2 max-w-prose">
        Requests from the Build your care form: care that does not fit the standard plans. Reply to the family in the Inbox, then write a quote from the
        request. The status follows the quote.
      </p>
      <div className="mt-6">
        <StatusTabs label="Custom care status" tabs={CUSTOM_CARE_FILTERS.map((f, i) => ({ href: `/admin/custom-care?show=${f.key}`, label: f.label, count: counts[i].count ?? 0, current: f.key === filter.key }))} />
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
            <span>Request</span>
            <span>Details</span>
            <span>Status</span>
            <span className="text-right">Sent</span>
          </RowHead>
          <RowList>
            {rows.map((r) => (
              <Row key={r.id} href={`/admin/custom-care/${r.id}`} cols={COLS}>
                <span className="min-w-0">
                  <span className="block font-bold">{r.full_name}</span>
                  <span className="block text-muted-foreground">{arrangementLabel(r.arrangement)} for {recipientLabel(r.recipient).toLowerCase()}</span>
                </span>
                <span className="min-w-0 text-muted-foreground">
                  {[r.location, durationLabel(r.duration), `${r.services.length} ${r.services.length === 1 ? "service" : "services"}`, r.abroad ? "from abroad" : ""].filter(Boolean).join(" · ")}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{CUSTOM_CARE_STATUS_LABEL[r.status]}</Badge>
                  <span className="text-sm text-muted-foreground">since {lagosDate(r.status_changed_at)}</span>
                </span>
                <span className="text-muted-foreground tabular-nums lg:text-right">{lagosDate(r.created_at)}</span>
              </Row>
            ))}
          </RowList>
          <Pager path="/admin/custom-care" params={{ show: filter.key }} page={pg.page} size={pg.size} total={total ?? 0} noun="requests" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,2fr)_minmax(0,1.5fr)_7rem]"
