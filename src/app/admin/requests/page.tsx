import type { Metadata } from "next"
import { Pager } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs, byDay, lagosTime } from "@/components/admin/list-ui"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import { isUrgent } from "@/lib/urgency"
import { STAGE_LABEL, requestStage } from "@/lib/family/stage"
import { AGE_BAND_LABEL } from "@/lib/validation/caregiver"

export const metadata: Metadata = { title: "Requests | Loving Keepers admin" }

const FILTERS = [
  { key: "requested", label: "To match" },
  { key: "shortlisted", label: "Waiting for the family" },
  { key: "booked", label: "Chosen" },
  { key: "no_match", label: "No match" },
  { key: "cancelled", label: "Cancelled" },
] as const
type Filter = (typeof FILTERS)[number]["key"]

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { status: raw, page } = await searchParams
  const pg = paging(page)
  const status: Filter = FILTERS.some((f) => f.key === raw) ? (raw as Filter) : "requested"
  const open = status === "requested" || status === "shortlisted"

  const supabase = await createClient()
  const [{ data: rows, error, count: total }, ...counts] = await Promise.all([
    supabase
      .from("booking_requests")
      .select("id, status, start_at, hours, needs_review, reviewed_at, review_started_at, created_at, care_recipients(name, age_band), services(name), packages:package_code(name), service_areas:area_id(name), shortlists(id, sent_to_family_at)", { count: "exact" })
      .eq("status", status)
      // Open requests: the soonest start first. Closed ones: the newest first.
      .order("start_at", { ascending: open })
      .order("id")
      .range(pg.from, pg.to),
    ...FILTERS.map((f) => supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", f.key)),
  ])

  // Requests with a question still waiting for the family.
  const { data: waiting } = rows?.length
    ? await supabase.from("request_questions").select("request_id").is("answered_at", null).in("request_id", rows.map((r) => r.id))
    : { data: [] as { request_id: string }[] }
  const asked = new Set((waiting ?? []).map((w) => w.request_id))

  const groups = open ? byDay(rows ?? [], (r) => r.start_at) : [{ label: "", rows: rows ?? [] }]

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl">Care requests</h1>
        <p className="text-muted-foreground">{open ? "Grouped by start day, soonest first" : "Newest first"}</p>
      </div>
      <div className="mt-6">
        <StatusTabs
          label="Request status"
          tabs={FILTERS.map((f, i) => ({ href: `/admin/requests?status=${f.key}`, label: f.label, count: counts[i].count ?? 0, current: f.key === status, alert: f.key === "requested" }))}
        />
      </div>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">Nothing here right now.</p>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {groups.map((g) => (
            <section key={g.label || "all"} aria-label={g.label || undefined}>
              {g.label && (
                <h2 className="mb-2 text-lg">
                  {g.label} <span className="font-normal text-muted-foreground">({g.rows.length})</span>
                </h2>
              )}
              <RowHead cols={COLS}>
                <span>Request</span>
                <span>Starts</span>
                <span>Area</span>
                <span>Where it is</span>
              </RowHead>
              <RowList>
                {g.rows.map((r) => {
                  const sent = r.shortlists.filter((x) => x.sent_to_family_at).length
                  const urgent = open && isUrgent(r.start_at, r.created_at)
                  const toReview = r.needs_review && !r.reviewed_at
                  const stage = STAGE_LABEL[requestStage({ status: r.status, reviewStartedAt: r.review_started_at, openQuestion: asked.has(r.id) })].replace(
                    "Choose your caregiver",
                    "Waiting for the family to choose",
                  )
                  return (
                    <Row key={r.id} href={`/admin/requests/${r.id}`} cols={COLS}>
                      <span className="min-w-0">
                        <span className="block font-bold">
                          {r.services?.name}
                          {r.packages?.name ? `, ${r.packages.name}` : ""}
                        </span>
                        <span className="block text-muted-foreground">
                          for {r.care_recipients?.name}
                          {r.care_recipients?.age_band ? ` (${AGE_BAND_LABEL[r.care_recipients.age_band as keyof typeof AGE_BAND_LABEL] ?? r.care_recipients.age_band})` : ""}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {open ? lagosTime(r.start_at) : lagosDateTime(r.start_at)}
                        {r.hours ? <span className="text-muted-foreground">, {r.hours} h</span> : null}
                      </span>
                      <span className="text-muted-foreground lg:text-foreground">{r.service_areas?.name ?? "No area"}</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {urgent && <Badge tone="urgent">Urgent</Badge>}
                        {open && toReview && <Badge tone="warn">Needs your review</Badge>}
                        {open && asked.has(r.id) && <Badge tone="info">Question for the customer</Badge>}
                        {open && <span className="text-base">{stage}</span>}
                        {open && r.shortlists.length > 0 && (
                          <span className="text-base text-muted-foreground">
                            · {r.shortlists.length} shortlisted, {sent} sent
                          </span>
                        )}
                        {!open && <Badge>{FILTERS.find((f) => f.key === r.status)?.label ?? r.status}</Badge>}
                      </span>
                    </Row>
                  )
                })}
              </RowList>
            </section>
          ))}
          <Pager path="/admin/requests" params={{ status }} page={pg.page} size={pg.size} total={total ?? 0} noun="requests" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2.2fr)]"
