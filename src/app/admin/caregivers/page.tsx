import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, ListChecks } from "lucide-react"
import { requireArea } from "@/lib/auth/session"
import { loadQueue, QUEUE_FILTERS, queueCounts, type QueueFilter } from "@/lib/admin/review"
import { ReviewQueue } from "@/components/admin/review/queue"

export const metadata: Metadata = { title: "Caregivers | Loving Keepers admin" }

/** Old links used ?stage=applied and so on. */
function pickFilter(show?: string, stage?: string): QueueFilter {
  if (QUEUE_FILTERS.some((f) => f.key === show)) return show as QueueFilter
  if (stage === "approved" || stage === "suspended" || stage === "rejected" || stage === "draft") return stage
  return "waiting"
}

export default async function CaregiversPage({ searchParams }: { searchParams: Promise<{ show?: string; stage?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { show, stage } = await searchParams
  const filter = pickFilter(show, stage)
  const [rows, counts] = await Promise.all([loadQueue(filter), queueCounts()])
  const first = rows[0]

  return (
    <>
      <h1 className="text-3xl">Caregivers</h1>
      <div className="mt-6 grid overflow-hidden rounded-xl bg-card ring-1 ring-line lg:h-[calc(100vh-10rem)] lg:grid-cols-[320px_1fr]">
        <div className="min-h-0 border-line lg:border-r">
          <ReviewQueue filter={filter} rows={rows} counts={counts} />
        </div>
        <div className="hidden flex-col items-center justify-center gap-3 p-10 text-center lg:flex">
          <ListChecks aria-hidden className="size-12 text-primary" />
          {filter === "waiting" && first ? (
            <>
              <p className="text-xl font-bold">{counts.waiting} {counts.waiting === 1 ? "applicant is" : "applicants are"} waiting</p>
              <p className="max-w-[40ch] text-muted-foreground">Start with the person who has waited longest. After each decision you go straight to the next.</p>
              <Link href={`/admin/caregivers/${first.id}`} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground hover:bg-accent-hover">
                Start with {first.name} <ArrowRight aria-hidden className="size-5" />
              </Link>
            </>
          ) : (
            <p className="text-lg text-muted-foreground">{rows.length ? "Choose someone from the list." : "Nobody here right now."}</p>
          )}
        </div>
      </div>
    </>
  )
}
