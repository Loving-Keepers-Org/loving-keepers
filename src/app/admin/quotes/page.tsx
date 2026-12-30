import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { AdminsOnly } from "@/components/admin/quote-admins-only"
import { buttonVariants } from "@/components/ui/button"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"
import { QUOTE_STATUS_LABEL, lagosToday, quoteShownStatus } from "@/lib/validation/quote"

export const metadata: Metadata = { title: "Quotes | Loving Keepers admin" }

const FILTERS = [
  { key: "open", label: "Open", statuses: ["draft", "sent"] },
  { key: "accepted", label: "Accepted", statuses: ["accepted"] },
  { key: "closed", label: "Declined or withdrawn", statuses: ["declined", "withdrawn"] },
] as const
type Filter = (typeof FILTERS)[number]

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <AdminsOnly />
  const { show } = await searchParams
  const filter: Filter = FILTERS.find((f) => f.key === show) ?? FILTERS[0]
  const today = lagosToday()

  const supabase = await createClient()
  const { data: rows, error } = await supabase
    .from("quotes")
    .select("id, email, full_name, title, status, start_date, end_date, price_kobo, expires_on, created_at, services(name)")
    .in("status", [...filter.statuses])
    .order("created_at", { ascending: false })
    .limit(200)

  return (
    <>
      <AdminNav current="quotes" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl">Custom quotes</h1>
        <Link href="/admin/quotes/new" className={buttonVariants()}>
          Write a quote
        </Link>
      </div>
      <p className="mt-2 max-w-prose">
        For care the daily, weekly and monthly plans don&apos;t fit, such as overnight care or a hospital stay. The family gets an email, opens the
        quote signed in with that address, and accepts or declines it. Accepting makes a care request at your price, which you then match as usual.
      </p>
      <nav aria-label="Quote status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <li key={f.key}>
              <Link
                href={`/admin/quotes?show=${f.key}`}
                aria-current={f.key === filter.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-bold",
                  f.key === filter.key ? "border-foreground bg-foreground text-background" : "border-input bg-surface hover:bg-mist",
                )}
              >
                {f.label}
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
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">No quotes here.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((q) => {
            const shown = quoteShownStatus(q, today)
            return (
              <li key={q.id}>
                <Link
                  href={`/admin/quotes/${q.id}`}
                  className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
                >
                  <span className="text-lg font-bold">{q.title}</span>
                  <span className="text-muted-foreground">
                    {q.full_name || q.email} · {q.services?.name} · {formatNaira(q.price_kobo)} · from {lagosDate(`${q.start_date}T12:00:00+01:00`)}
                  </span>
                  <span className={shown === "expired" ? "font-bold text-destructive" : shown === "draft" ? "font-bold" : undefined}>
                    {QUOTE_STATUS_LABEL[shown]}
                    {shown === "sent" && `, open until ${lagosDate(`${q.expires_on}T12:00:00+01:00`)}`}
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
