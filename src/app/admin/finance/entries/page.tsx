import type { Metadata } from "next"
import Link from "next/link"
import { EntryForm, VoidEntry, type EntryDraft } from "@/components/admin/finance/entry-form"
import { PeriodBar, rangeParams, rangeQuery } from "@/components/admin/finance/period"
import { ReceiptButton } from "@/components/admin/finance/receipt"
import { Badge } from "@/components/admin/list-ui"
import { Pager } from "@/components/admin/pager"
import { paging } from "@/lib/admin/paging"
import { ENTRY_KINDS, PAID_VIA, categoryLabel, lagosToday, parseRange, type EntryKind } from "@/lib/finance/books"
import { lagosDate } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Expenses and other money | Loving Keepers admin" }
export const dynamic = "force-dynamic"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string; kind?: string; voided?: string; edit?: string; page?: string }> }) {
  const sp = await searchParams
  const range = parseRange(sp)
  const kind = sp.kind && sp.kind in ENTRY_KINDS ? (sp.kind as EntryKind) : null
  const voided = sp.voided === "1"
  const pg = paging(sp.page)
  const db = await createClient()
  let query = db.from("finance_entries").select("*", { count: "exact" }).gte("occurred_on", range.from).lte("occurred_on", range.to)
  if (kind) query = query.eq("kind", kind)
  if (!voided) query = query.is("voided_at", null)
  const [{ data: rows, error, count }, editing, closedMonths] = await Promise.all([
    query.order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).range(pg.from, pg.to),
    sp.edit && UUID.test(sp.edit) ? db.from("finance_entries").select("*").eq("id", sp.edit).is("voided_at", null).maybeSingle() : Promise.resolve({ data: null }),
    db.from("finance_months").select("month"),
  ])
  const closed = new Set((closedMonths.data ?? []).map((m) => m.month.slice(0, 7)))
  const today = lagosToday()
  const e = editing.data
  const draft: EntryDraft | undefined = e
    ? { id: e.id, kind: e.kind as EntryKind, category: e.category, occurred_on: e.occurred_on, description: e.description, counterparty: e.counterparty, amount: (e.amount_kobo / 100).toString(), paid_via: e.paid_via as EntryDraft["paid_via"], reference: e.reference, receipt_path: e.receipt_path }
    : undefined
  const params = { ...rangeParams(range), kind, voided: voided ? "1" : null }

  return (
    <div className="flex min-w-0 flex-col gap-6 [&>*]:min-w-0">
      <section aria-labelledby="new-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="new-h" className="text-xl">{draft ? "Change this entry" : "Record money in or out"}</h2>
          {draft && <Link href="/admin/finance/entries" className="font-bold underline underline-offset-4">Cancel</Link>}
        </div>
        <p className="mt-1 text-muted-foreground">Payments, refunds, Paystack fees and caregiver payouts are recorded automatically. Add everything else here: rent, salaries, ads, bank charges, owner top-ups.</p>
        <div className="mt-4"><EntryForm key={draft?.id ?? "new"} initial={draft} today={today} /></div>
      </section>

      <PeriodBar path="/admin/finance/entries" range={range} extra={{ kind, voided: voided ? "1" : null }} exportHref={`/admin/finance/export?kind=entries&${rangeQuery(range, { kind_filter: kind, voided: voided ? "1" : null })}`} />
      <nav aria-label="Kind" className="flex flex-wrap items-center gap-2">
        {[null, ...(Object.keys(ENTRY_KINDS) as EntryKind[])].map((k) => (
          <Link key={k ?? "all"} href={`/admin/finance/entries?${new URLSearchParams(Object.entries({ ...params, kind: k, page: null }).filter((x): x is [string, string] => !!x[1])).toString()}`} aria-current={k === kind ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-4 ${k === kind ? "bg-foreground font-bold text-white" : "bg-card ring-1 ring-line hover:bg-mist"}`}>
            {k ? ENTRY_KINDS[k].label : "All"}
          </Link>
        ))}
        <Link href={`/admin/finance/entries?${new URLSearchParams(Object.entries({ ...params, voided: voided ? null : "1", page: null }).filter((x): x is [string, string] => !!x[1])).toString()}`} className="ml-auto inline-flex min-h-10 items-center text-muted-foreground underline underline-offset-4">
          {voided ? "Hide voided" : "Show voided"}
        </Link>
      </nav>

      {error ? (
        <p role="alert" className="font-bold text-destructive">The entries could not be loaded. Refresh the page.</p>
      ) : !rows?.length ? (
        <p className="rounded-xl bg-card p-6 text-muted-foreground">Nothing recorded for {range.label}.</p>
      ) : (
        <div>
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-line">
            <table className="w-full min-w-[820px] text-left">
              <thead className="bg-mist/70 text-sm text-muted-foreground">
                <tr><th scope="col" className="px-4 py-2.5 font-bold">Date</th><th scope="col" className="py-2.5 font-bold">Description</th><th scope="col" className="py-2.5 font-bold">Category</th><th scope="col" className="py-2.5 font-bold">Paid via</th><th scope="col" className="py-2.5 text-right font-bold">Amount</th><th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const locked = closed.has(r.occurred_on.slice(0, 7))
                  const sign = r.kind === "income" || r.kind === "capital_in" ? "+" : "−"
                  return (
                    <tr key={r.id} className={r.voided_at ? "text-muted-foreground line-through decoration-1" : "hover:bg-mist/40"}>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{lagosDate(`${r.occurred_on}T12:00:00+01:00`)}</td>
                      <td className="py-2.5">
                        <span className="block font-bold">{r.description}</span>
                        <span className="block text-sm text-muted-foreground">{[r.counterparty, r.reference].filter(Boolean).join(" · ")}{r.voided_at ? ` Voided: ${r.void_reason}` : ""}</span>
                      </td>
                      <td className="py-2.5"><Badge tone={r.kind === "expense" ? "warn" : r.kind === "income" ? "ok" : "info"}>{categoryLabel(r.category)}</Badge></td>
                      <td className="py-2.5 text-muted-foreground">{PAID_VIA[r.paid_via as keyof typeof PAID_VIA] ?? r.paid_via}</td>
                      <td className="py-2.5 text-right font-bold whitespace-nowrap tabular-nums">{sign}{formatNaira(r.amount_kobo)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center justify-end gap-x-4">
                          {r.receipt_path && <ReceiptButton path={r.receipt_path} />}
                          {!r.voided_at && !locked && <Link href={`/admin/finance/entries?edit=${r.id}`} className="inline-flex min-h-11 items-center font-bold underline-offset-4 hover:underline">Change</Link>}
                          {!r.voided_at && !locked && <VoidEntry id={r.id} />}
                          {locked && !r.voided_at && <span className="text-sm text-muted-foreground">Month closed</span>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pager path="/admin/finance/entries" params={params} page={pg.page} size={pg.size} total={count ?? 0} noun="entries" />
        </div>
      )}
    </div>
  )
}
