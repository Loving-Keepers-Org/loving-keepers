import type { Metadata } from "next"
import { FinanceOverview, type MonthRow } from "@/components/admin/finance/overview"
import { buildStatement, lagosToday, parseRange, type Summary } from "@/lib/finance/books"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Finance | Loving Keepers admin" }
export const dynamic = "force-dynamic"

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const range = parseRange(await searchParams)
  const db = await createClient()
  const [summary, series, closed] = await Promise.all([
    db.rpc("finance_summary", { p_from: range.from, p_to: range.to }),
    db.rpc("finance_months_series", { p_last_month: range.to }),
    range.month ? db.from("finance_months").select("closed_at, note").eq("month", range.from).maybeSingle() : Promise.resolve({ data: null }),
  ])
  if (summary.error || !summary.data) return <p role="alert" className="rounded-xl bg-card p-5 font-bold text-destructive">The figures could not be loaded. Refresh the page.</p>
  const s = summary.data as unknown as Summary
  return (
    <FinanceOverview
      range={range}
      st={buildStatement(s)}
      summary={s}
      months={(series.data ?? []) as MonthRow[]}
      closed={closed.data ? { at: lagosDateTime(closed.data.closed_at), note: closed.data.note } : null}
      today={lagosToday()}
    />
  )
}
