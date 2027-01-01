import Link from "next/link"
import { ChevronRight, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { STAGE_LABEL, type Stage } from "@/lib/family/stage"
import type { CareRow } from "@/lib/family/care"

// Lists for the customer area: a request or booking per row, with a date block and its stage.

const STAGE_TONE: Record<Stage, string> = {
  received: "bg-mist",
  under_review: "bg-mist",
  info_needed: "bg-tint-marigold",
  choose: "bg-tint-marigold",
  awaiting_payment: "bg-tint-marigold",
  confirmed: "bg-tint-sky",
  in_progress: "bg-tint-sky",
  care_finished: "bg-tint-lilac",
  issue: "bg-tint-coral",
  completed: "bg-mist text-muted-foreground",
  no_match: "bg-tint-coral",
  cancelled: "bg-mist text-muted-foreground",
}

export function StagePill({ stage }: { stage: Stage }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap", STAGE_TONE[stage])}>{STAGE_LABEL[stage]}</span>
}

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...o }).format(new Date(iso))

export function CareList({ rows }: { rows: CareRow[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={r.href} className="group flex items-center gap-3 py-3 first:pt-0 sm:gap-4">
            <span aria-hidden className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-mist py-1.5 leading-tight">
              <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{part(r.startAt, { month: "short" })}</span>
              <span className="text-xl font-bold">{part(r.startAt, { day: "numeric" })}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-bold group-hover:text-accent">
                  {r.service} for {r.who}
                </span>
                <span className="block text-base text-muted-foreground">
                  {part(r.startAt, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {part(r.startAt, { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase()}
                  {r.hours ? ` · ${r.hours} ${r.hours === 1 ? "hour" : "hours"}` : ""}
                </span>
              </span>
              <span>
                <StagePill stage={r.stage} />
              </span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** A friendly empty state with one next step. */
export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-surface px-6 py-10 text-center shadow-[0_12px_30px_rgb(15_58_61/0.16)] ring-1 ring-line/60">
      <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
        <Icon className="size-7" />
      </span>
      <h2 className="mt-4 text-xl">{title}</h2>
      <p className="mt-1 max-w-sm text-muted-foreground">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** A number with a label, optionally a link to where it comes from. */
export function Stat({ label, value, href, tone }: { label: string; value: string | number; href?: string; tone?: "act" }) {
  const body = (
    <>
      <dt className="text-base text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "act" && "text-accent")}>{value}</dd>
    </>
  )
  const box = "flex flex-col rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5"
  return href ? (
    <Link href={href} className={cn(box, "hover:ring-accent")}>
      <dl>{body}</dl>
    </Link>
  ) : (
    <div className={box}>
      <dl>{body}</dl>
    </div>
  )
}
