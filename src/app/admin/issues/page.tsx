import type { Metadata } from "next"
import { Pager } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList } from "@/components/admin/list-ui"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { ISSUE_SEVERITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL, STATES_FOR, parseIssueFilters } from "@/lib/admin/issues"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Issues | Loving Keepers admin" }

const SEVERITY_TONE = { critical: "urgent", high: "warn", medium: "info", low: "quiet" } as const

export default async function IssuesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const sp = await searchParams
  const f = parseIssueFilters(sp)
  const pg = paging(sp.page)
  const me = access.session.profile.id

  const supabase = await createClient()
  let query = supabase
    .from("issues")
    .select(
      "id, type, severity, status, description, disputed_kobo, created_at, booking_id, owner:profiles!issues_owner_id_fkey(full_name), raiser:profiles!issues_raised_by_fkey(full_name, role), bookings(care_recipients(name))",
      { count: "exact" },
    )
    .in("status", STATES_FOR[f.state])
  // Open issues: the most severe first (emergencies are always critical), then newest.
  if (f.state === "open") query = query.order("severity", { ascending: false })
  query = query.order("created_at", { ascending: false }).order("id").range(pg.from, pg.to)
  if (f.type) query = query.eq("type", f.type)
  if (f.severity) query = query.eq("severity", f.severity)
  if (f.owner === "me") query = query.eq("owner_id", me)
  if (f.owner === "none") query = query.is("owner_id", null)
  const { data: rows, error, count: total } = await query
  const sorted = rows ?? []
  const params = { state: f.state, type: f.type, severity: f.severity, owner: f.owner }

  return (
    <>
      <h1 className="text-3xl">Issues and incidents</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Emergencies, incidents, complaints and payment disputes, from families, caregivers and coordinators. To log one reported by phone,
        open the booking.
      </p>

      <form method="get" className="mt-6 grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div className="float-field" data-float="auto">
          <Label htmlFor="state" className="float-label">Show</Label>
          <Select id="state" name="state" defaultValue={f.state}>
            <option value="open">Open</option>
            <option value="closed">Resolved and closed</option>
            <option value="all">All</option>
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="type" className="float-label">Type</Label>
          <Select id="type" name="type" defaultValue={f.type ?? ""}>
            <option value="">Any type</option>
            {Object.entries(ISSUE_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="severity" className="float-label">Severity</Label>
          <Select id="severity" name="severity" defaultValue={f.severity ?? ""}>
            <option value="">Any severity</option>
            {Object.entries(ISSUE_SEVERITY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="owner" className="float-label">Owner</Label>
          <Select id="owner" name="owner" defaultValue={f.owner ?? ""}>
            <option value="">Anyone</option>
            <option value="me">Mine</option>
            <option value="none">No owner yet</option>
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Show issues
        </Button>
      </form>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !sorted.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">No issues match.</p>
      ) : (
        <div className="mt-6">
          <RowHead cols={COLS}>
            <span>Issue</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Owner</span>
            <span className="text-right">Raised</span>
          </RowHead>
          <RowList>
            {sorted.map((i) => (
              <Row key={i.id} href={`/admin/issues/${i.id}`} cols={COLS}>
                <span className="min-w-0">
                  <span className="block font-bold">
                    {ISSUE_TYPE_LABEL[i.type]}
                    {i.bookings?.care_recipients?.name ? ` for ${i.bookings.care_recipients.name}` : ""}
                    {i.disputed_kobo > 0 ? `, ${formatNaira(i.disputed_kobo)} disputed` : ""}
                  </span>
                  <span className="line-clamp-1 block text-muted-foreground">{i.description}</span>
                  <span className="block text-sm text-muted-foreground">Raised by {i.raiser?.full_name ?? "someone"}</span>
                </span>
                <span><Badge tone={i.type === "emergency" && (i.status === "open" || i.status === "investigating") ? "urgent" : SEVERITY_TONE[i.severity]}>{ISSUE_SEVERITY_LABEL[i.severity]}</Badge></span>
                <span>{ISSUE_STATUS_LABEL[i.status]}</span>
                <span className={i.owner?.full_name ? "" : "text-muted-foreground"}>{i.owner?.full_name ?? "No owner yet"}</span>
                <span className="text-muted-foreground tabular-nums lg:text-right">{lagosDateTime(i.created_at)}</span>
              </Row>
            ))}
          </RowList>
          <Pager path="/admin/issues" params={params} page={pg.page} size={pg.size} total={total ?? 0} noun="issues" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,2.4fr)_7rem_minmax(0,1fr)_minmax(0,1fr)_9rem]"
