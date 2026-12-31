import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import { isUrgent } from "@/lib/urgency"
import { STAGE_LABEL, requestStage } from "@/lib/family/stage"

export const metadata: Metadata = { title: "Requests | Loving Keepers admin" }

const FILTERS = [
  { key: "requested", label: "To match" },
  { key: "shortlisted", label: "Waiting for the family" },
  { key: "booked", label: "Chosen" },
  { key: "no_match", label: "No match" },
  { key: "cancelled", label: "Cancelled" },
] as const
type Filter = (typeof FILTERS)[number]["key"]

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { status: raw } = await searchParams
  const status: Filter = FILTERS.some((f) => f.key === raw) ? (raw as Filter) : "requested"
  const open = status === "requested" || status === "shortlisted"

  const supabase = await createClient()
  const [{ data: rows, error }, ...counts] = await Promise.all([
    supabase
      .from("booking_requests")
      .select("id, status, start_at, hours, needs_review, reviewed_at, review_started_at, created_at, care_recipients(name, age_band), services(name), packages:package_code(name), service_areas:area_id(name), shortlists(id, sent_to_family_at)")
      .eq("status", status)
      // Open requests: the soonest start first. Closed ones: the newest first.
      .order("start_at", { ascending: open })
      .limit(100),
    ...FILTERS.map((f) => supabase.from("booking_requests").select("id", { count: "exact", head: true }).eq("status", f.key)),
  ])

  // Requests with a question still waiting for the family.
  const { data: waiting } = rows?.length
    ? await supabase.from("request_questions").select("request_id").is("answered_at", null).in("request_id", rows.map((r) => r.id))
    : { data: [] as { request_id: string }[] }
  const asked = new Set((waiting ?? []).map((w) => w.request_id))

  return (
    <>
      <AdminNav current="requests" />
      <h1 className="text-3xl">Care requests</h1>
      <nav aria-label="Request status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f, i) => (
            <li key={f.key}>
              <Link
                href={`/admin/requests?status=${f.key}`}
                aria-current={f.key === status ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  f.key === status ? "border-foreground bg-foreground text-background" : "border-input bg-surface hover:bg-mist",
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
          {rows.map((r) => {
            const sent = r.shortlists.filter((s) => s.sent_to_family_at).length
            return (
              <li key={r.id}>
                <Link
                  href={`/admin/requests/${r.id}`}
                  className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <span className="text-lg font-bold">
                    {r.services?.name}
                    {r.packages?.name ? `, ${r.packages.name}` : ""} for {r.care_recipients?.name}
                  </span>
                  <span className="text-muted-foreground">
                    {isUrgent(r.start_at, r.created_at) && <span className="mr-2 rounded-full bg-destructive px-2.5 py-0.5 text-sm font-bold text-white">Urgent</span>}
                    Starts {lagosDateTime(r.start_at)} · {r.service_areas?.name ?? "No area"}
                  </span>
                  {open && (
                    <span className="font-bold">
                      {STAGE_LABEL[
                        requestStage({ status: r.status, reviewStartedAt: r.review_started_at, openQuestion: asked.has(r.id) })
                      ].replace("Choose your caregiver", "Waiting for the family to choose")}
                    </span>
                  )}
                  {open && (
                    <span className={r.needs_review && !r.reviewed_at ? "font-bold" : "text-muted-foreground"}>
                      {r.needs_review ? (r.reviewed_at ? "Sensitive, reviewed" : "Sensitive: needs your review") : "Standard"}
                      {` · ${r.shortlists.length} shortlisted, ${sent} sent`}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
