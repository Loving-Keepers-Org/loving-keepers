import Link from "next/link"
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from "lucide-react"
import { cn } from "cn"
import { BarChart, Spark } from "@/components/admin/overview/charts"
import { PERIODS, bucketLabel, change, periodInfo, shortNaira, waited, type Overview, type Period } from "@/lib/admin/overview"
import { formatNaira } from "@/lib/money"

// The overview's layout, fed by src/app/admin/page.tsx (kept apart so it can be previewed with
// sample data).

export type Tone = "urgent" | "attention" | "routine"
export type Task = { tone: Tone; title: string; details: string; since: string | null; href: string; action: string }
const TONE_DOT: Record<Tone, string> = { urgent: "bg-destructive", attention: "bg-[#d99a2b]", routine: "bg-accent" }
const TONE_LABEL: Record<Tone, string> = { urgent: "Urgent", attention: "Soon", routine: "Routine" }

export function OverviewView({ o, tasks, hello, today, period }: { o: Overview | null; tasks: Task[]; hello: string; today: string; period: Period }) {
  const info = periodInfo(period)
  const series = o?.series ?? []
  const k = o?.kpi
  const tiles = o
    ? [
        ...(o.money
          ? [
              { label: "Paid in", value: shortNaira(k!.paid_in ?? 0), full: formatNaira(k!.paid_in ?? 0), delta: change(k!.paid_in ?? 0, k!.paid_in_prev ?? 0, true), spark: series.map((p) => p.paid_in ?? 0), hint: "Booking payments and placement fees" },
              { label: "Our share", value: shortNaira(k!.ours ?? 0), full: formatNaira(k!.ours ?? 0), delta: change(k!.ours ?? 0, k!.ours_prev ?? 0, true), spark: series.map((p) => p.ours ?? 0), hint: "What we keep, before refunds and Paystack fees" },
            ]
          : [
              { label: "Care requests", value: String(o.funnel.requests), full: null, delta: null, spark: [], hint: "New in this period" },
              { label: "Bookings paid", value: String(o.funnel.paid), full: null, delta: null, spark: [], hint: "From this period's requests" },
            ]),
        { label: "Visits completed", value: String(k!.visits), full: null, delta: change(k!.visits, k!.visits_prev, false), spark: series.map((p) => p.visits), hint: "Checked out" },
        { label: "Active caregivers", value: String(k!.caregivers), full: null, delta: k!.approved ? { text: `+${k!.approved} approved`, dir: "up" as const } : { text: "None approved", dir: "flat" as const }, spark: [], hint: "Approved to work" },
      ]
    : []
  const metric = o?.money ? "paid_in" : "visits"
  const bars = series.map((p) => {
    const l = bucketLabel(p.at, period)
    const v = (metric === "paid_in" ? p.paid_in : p.visits) ?? 0
    return { key: p.at, short: l.short, long: l.long, value: v, shown: metric === "paid_in" ? formatNaira(v) : `${v} ${v === 1 ? "visit" : "visits"}` }
  })
  const fu = o?.funnel
  const steps = fu ? [["Requests", fu.requests], ["Matched", fu.matched], ["Paid", fu.paid], ["Completed", fu.completed]] as const : []

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground">{today}</p>
          <h1 className="text-3xl text-balance sm:text-4xl">{hello}</h1>
        </div>
        <nav aria-label="Period" className="w-full sm:w-auto">
          <ul className="grid grid-cols-4 rounded-full bg-card p-1 ring-1 ring-line sm:flex">
            {PERIODS.map((p) => (
              <li key={p.key}>
                <Link href={p.key === "7d" ? "/admin" : `/admin?period=${p.key}`} aria-current={p.key === period ? "page" : undefined} scroll={false} className={cn("inline-flex min-h-10 w-full items-center justify-center rounded-full px-2 whitespace-nowrap sm:px-4", p.key === period ? "bg-foreground font-bold text-white" : "text-muted-foreground hover:text-foreground")}>
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {!o ? (
        <p role="alert" className="mt-6 rounded-xl bg-card p-5 font-bold text-destructive">The figures could not be loaded. Refresh the page.</p>
      ) : (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tiles.map((t) => (
              <li key={t.label} className="flex flex-col rounded-2xl bg-card p-5 ring-1 ring-line">
                <p className="text-muted-foreground">{t.label}</p>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-3xl font-bold tabular-nums" title={t.full ?? undefined}>{t.value}</p>
                    {t.delta && (
                      <p className={cn("mt-1 inline-flex items-center gap-0.5 text-sm font-bold", t.delta.dir === "up" ? "text-accent" : t.delta.dir === "down" ? "text-destructive" : "text-muted-foreground")}>
                        {t.delta.dir === "up" ? <ArrowUpRight aria-hidden className="size-4" /> : t.delta.dir === "down" ? <ArrowDownRight aria-hidden className="size-4" /> : <Minus aria-hidden className="size-4" />}
                        {t.delta.text}
                        <span className="sr-only"> compared with {info.prev}</span>
                      </p>
                    )}
                  </div>
                  {t.spark.some((v) => v > 0) && <Spark values={t.spark} className="mb-1" />}
                </div>
                <p className="mt-auto pt-2 text-sm text-muted-foreground">{t.hint}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_1fr] [&>*]:min-w-0">
            <section aria-labelledby="chart-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="chart-h" className="text-xl">{metric === "paid_in" ? "Paid in" : "Visits completed"} per {info.unit}</h2>
                <span className="text-muted-foreground">{info.label === "Today" ? "Today, Lagos time" : `Last ${info.label}`}</span>
              </div>
              <div className="mt-12">
                <BarChart bars={bars} caption={`${metric === "paid_in" ? "Paid in" : "Visits completed"} per ${info.unit}, ${info.label.toLowerCase()}`} empty={metric === "paid_in" ? "No payments in this period yet" : "No visits in this period yet"} />
              </div>
            </section>
            <section aria-labelledby="funnel-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="funnel-h" className="text-xl">Request funnel</h2>
                <span className="text-muted-foreground">Requests made in this period</span>
              </div>
              <ol className="mt-5 flex flex-col gap-4">
                {steps.map(([label, n]) => {
                  const pct = fu!.requests ? Math.round((n / fu!.requests) * 100) : 0
                  return (
                    <li key={label}>
                      <div className="flex justify-between gap-3"><span>{label}</span><span className="font-bold tabular-nums">{n}<span className="font-normal text-muted-foreground"> · {pct}%</span></span></div>
                      <div className="mt-1.5 h-2.5 rounded-full bg-mist" aria-hidden><div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
                    </li>
                  )
                })}
              </ol>
              {fu!.requests === 0 && <p className="mt-4 text-muted-foreground">No requests in this period yet.</p>}
            </section>
          </div>
        </>
      )}

      <section aria-labelledby="queue-h" className="mt-6 overflow-hidden rounded-2xl bg-card ring-1 ring-line">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-4">
          <h2 id="queue-h" className="text-xl">Work queue</h2>
          <span className="text-muted-foreground">{tasks.length ? `${tasks.length} open` : "All clear"}</span>
        </div>
        {tasks.length ? (
          <table className="w-full text-left">
            <thead className="hidden bg-mist/70 text-sm text-muted-foreground md:table-header-group">
              <tr><th scope="col" className="px-5 py-2.5 font-bold">Priority</th><th scope="col" className="py-2.5 font-bold">Item</th><th scope="col" className="hidden py-2.5 font-bold lg:table-cell">Details</th><th scope="col" className="py-2.5 font-bold">Waiting</th><th scope="col"><span className="sr-only">Action</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tasks.map((t) => (
                <tr key={t.title} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-mist/50 md:table-row md:p-0">
                  <td className="md:px-5 md:py-3"><span className="inline-flex items-center gap-2 text-sm font-bold"><span aria-hidden className={cn("size-2.5 rounded-full", TONE_DOT[t.tone])} />{TONE_LABEL[t.tone]}</span></td>
                  <td className="w-full font-bold md:w-auto md:py-3">{t.title}</td>
                  <td className="hidden py-3 text-muted-foreground lg:table-cell">{t.details}</td>
                  <td className="text-sm text-muted-foreground tabular-nums md:py-3 md:text-base">{t.since ? waited(t.since) : ""}</td>
                  <td className="ml-auto md:pr-5 md:text-right"><Link href={t.href} className="inline-flex min-h-11 items-center gap-1 font-bold whitespace-nowrap text-accent underline-offset-4 hover:underline">{t.action}<ArrowRight aria-hidden className="size-4" /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-5 pb-5 text-muted-foreground">No open issues, chats, requests, applications, failed payouts or payment checks.</p>
        )}
      </section>
    </>
  )
}
