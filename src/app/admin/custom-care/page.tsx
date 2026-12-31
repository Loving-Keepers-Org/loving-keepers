import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { CUSTOM_CARE_FILTERS, CUSTOM_CARE_STATUS_LABEL, arrangementLabel, durationLabel, recipientLabel } from "@/lib/admin/custom-care"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Custom care | Loving Keepers admin" }

export default async function CustomCarePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { show } = await searchParams
  const filter = CUSTOM_CARE_FILTERS.find((f) => f.key === show) ?? CUSTOM_CARE_FILTERS[0]

  const supabase = await createClient()
  const [{ data: rows, error }, ...counts] = await Promise.all([
    supabase
      .from("custom_care_requests")
      .select("id, full_name, recipient, location, arrangement, duration, services, abroad, status, status_changed_at, created_at")
      .in("status", [...filter.statuses])
      .order("created_at", { ascending: filter.key === "open" })
      .limit(200),
    ...CUSTOM_CARE_FILTERS.map((f) => supabase.from("custom_care_requests").select("id", { count: "exact", head: true }).in("status", [...f.statuses])),
  ])

  return (
    <>
      <AdminNav current="custom-care" />
      <h1 className="text-3xl">Custom care</h1>
      <p className="mt-2 max-w-prose">
        Requests from the Build your care form: care that does not fit the standard plans. Reply to the family in the Inbox, then write a quote from the
        request. The status follows the quote.
      </p>
      <nav aria-label="Custom care status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {CUSTOM_CARE_FILTERS.map((f, i) => (
            <li key={f.key}>
              <Link
                href={`/admin/custom-care?show=${f.key}`}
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
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/custom-care/${r.id}`}
                className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-lg font-bold">
                  {r.full_name}: {arrangementLabel(r.arrangement).toLowerCase()} for {recipientLabel(r.recipient).toLowerCase()}
                </span>
                <span className="text-muted-foreground">
                  {[r.location, durationLabel(r.duration), `${r.services.length} ${r.services.length === 1 ? "service" : "services"}`, r.abroad ? "from abroad" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                  {` · sent ${lagosDate(r.created_at)}`}
                </span>
                <span>
                  <span className="font-bold">{CUSTOM_CARE_STATUS_LABEL[r.status]}</span>
                  {` since ${lagosDate(r.status_changed_at)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
