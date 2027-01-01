import type { Metadata } from "next"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { ISSUE_SEVERITY_LABEL, ISSUE_STATUS_LABEL, ISSUE_TYPE_LABEL, STATES_FOR, parseIssueFilters } from "@/lib/admin/issues"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Issues | Loving Keepers admin" }

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const

export default async function IssuesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const f = parseIssueFilters(await searchParams)
  const me = access.session.profile.id

  const supabase = await createClient()
  let query = supabase
    .from("issues")
    .select(
      "id, type, severity, status, description, disputed_kobo, created_at, booking_id, owner:profiles!issues_owner_id_fkey(full_name), raiser:profiles!issues_raised_by_fkey(full_name, role), bookings(care_recipients(name))",
    )
    .in("status", STATES_FOR[f.state])
    .order("created_at", { ascending: false })
    .limit(200)
  if (f.type) query = query.eq("type", f.type)
  if (f.severity) query = query.eq("severity", f.severity)
  if (f.owner === "me") query = query.eq("owner_id", me)
  if (f.owner === "none") query = query.is("owner_id", null)
  const { data: rows, error } = await query
  // Open issues: emergencies and the most severe first, then newest.
  const sorted =
    f.state === "open"
      ? (rows ?? []).toSorted(
          (a, b) =>
            Number(b.type === "emergency") - Number(a.type === "emergency") || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
        )
      : (rows ?? [])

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
        <ul className="mt-6 flex flex-col gap-3">
          {sorted.map((i) => {
            const urgent = i.type === "emergency" && (i.status === "open" || i.status === "investigating")
            return (
              <li key={i.id}>
                <Link
                  href={`/admin/issues/${i.id}`}
                  className={`flex flex-col gap-1 rounded-xl bg-card p-5 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring ${urgent ? "ring-2 ring-destructive" : "ring-1 ring-border"}`}
                >
                  <span className="text-lg font-bold">
                    {ISSUE_TYPE_LABEL[i.type]}
                    {i.bookings?.care_recipients?.name ? ` for ${i.bookings.care_recipients.name}` : ""}
                    {i.disputed_kobo > 0 ? `, ${formatNaira(i.disputed_kobo)} disputed` : ""}
                  </span>
                  <span className="line-clamp-2">{i.description}</span>
                  <span className="text-base text-muted-foreground">
                    {ISSUE_STATUS_LABEL[i.status]} · {ISSUE_SEVERITY_LABEL[i.severity]} severity · {lagosDateTime(i.created_at)} · raised by{" "}
                    {i.raiser?.full_name ?? "someone"} · {i.owner?.full_name ? `owner ${i.owner.full_name}` : "no owner yet"}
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
