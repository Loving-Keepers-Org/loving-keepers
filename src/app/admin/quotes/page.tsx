import type { Metadata } from "next"
import Link from "next/link"
import { Pager, ListSearch } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs } from "@/components/admin/list-ui"
import { AdminsOnly } from "@/components/admin/quote-admins-only"
import { buttonVariants } from "@/components/ui/button"
import { paging } from "@/lib/admin/paging"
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

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") return <AdminsOnly />
  const sp = await searchParams
  const filter: Filter = FILTERS.find((f) => f.key === sp.show) ?? FILTERS[0]
  const q = (sp.q ?? "").trim().slice(0, 80)
  const term = q.replace(/[,()*%\\]/g, " ").trim()
  const pg = paging(sp.page)
  const today = lagosToday()
  const params = { show: filter.key === "open" ? null : filter.key, q: q || null }

  const supabase = await createClient()
  const search = <T extends { or: (f: string) => T }>(query: T): T => (term.length >= 2 ? query.or(`title.ilike.*${term}*,full_name.ilike.*${term}*,email.ilike.*${term}*`) : query)
  const [{ data: rows, error, count: total }, ...counts] = await Promise.all([
    search(supabase.from("quotes").select("id, email, full_name, title, status, start_date, end_date, price_kobo, expires_on, created_at, services(name)", { count: "exact" }))
      .in("status", [...filter.statuses])
      .order("created_at", { ascending: false })
      .order("id")
      .range(pg.from, pg.to),
    ...FILTERS.map((f) => search(supabase.from("quotes").select("id", { count: "exact", head: true })).in("status", [...f.statuses])),
  ])

  return (
    <>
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
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs label="Quote status" tabs={FILTERS.map((f, i) => ({ href: `/admin/quotes?${new URLSearchParams(Object.entries({ q: q || null, show: f.key === "open" ? null : f.key }).filter((e): e is [string, string] => !!e[1])).toString()}`, label: f.label, count: counts[i].count ?? 0, current: f.key === filter.key }))} />
        <ListSearch path="/admin/quotes" params={params} value={q} label="Find a quote" placeholder="Title, name or email" />
      </div>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The list could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">{q ? "No quotes match." : "No quotes here."}</p>
      ) : (
        <div className="mt-6">
          <RowHead cols={COLS}>
            <span>Quote</span>
            <span>Customer</span>
            <span>Starts</span>
            <span>Status</span>
            <span className="text-right">Price</span>
          </RowHead>
          <RowList>
            {rows.map((r) => {
              const shown = quoteShownStatus(r, today)
              return (
                <Row key={r.id} href={`/admin/quotes/${r.id}`} cols={COLS}>
                  <span className="min-w-0">
                    <span className="block font-bold">{r.title}</span>
                    <span className="block text-muted-foreground">{r.services?.name}</span>
                  </span>
                  <span className="min-w-0 break-all">{r.full_name || r.email}</span>
                  <span className="text-muted-foreground tabular-nums lg:text-foreground">{lagosDate(`${r.start_date}T12:00:00+01:00`)}</span>
                  <span>
                    <Badge tone={shown === "expired" ? "urgent" : shown === "accepted" ? "ok" : shown === "sent" ? "info" : shown === "draft" ? "warn" : "quiet"}>{QUOTE_STATUS_LABEL[shown]}</Badge>
                    {shown === "sent" && <span className="mt-1 block text-sm text-muted-foreground">Open until {lagosDate(`${r.expires_on}T12:00:00+01:00`)}</span>}
                  </span>
                  <span className="font-bold tabular-nums lg:text-right">{formatNaira(r.price_kobo)}</span>
                </Row>
              )
            })}
          </RowList>
          <Pager path="/admin/quotes" params={params} page={pg.page} size={pg.size} total={total ?? 0} noun="quotes" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_8rem_minmax(0,1.2fr)_8rem]"
