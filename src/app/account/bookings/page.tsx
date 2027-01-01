import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight, ClipboardList, FileText } from "lucide-react"
import { StatusTabs } from "@/components/admin/list-ui"
import { Band, FloatCard, Lift } from "@/components/portal/band"
import { CareList, Empty } from "@/components/family/care-list"
import { buttonVariants } from "@/components/ui/button"
import { CLOSED, NEEDS_YOU, PAST, activeRows, getCare } from "@/lib/family/care"
import { lagosDate } from "@/lib/dates"
import { formatNaira } from "@/lib/money"

export const metadata: Metadata = { title: "Your bookings | Loving Keepers" }

const VIEWS = {
  active: { label: "Active", empty: "Nothing active right now. Requests you send and bookings still to happen appear here." },
  action: { label: "Needs you", empty: "Nothing needs you right now." },
  past: { label: "Past", empty: "Finished bookings appear here." },
  cancelled: { label: "Cancelled", empty: "Cancelled requests, and requests we could not match, appear here." },
} as const
type View = keyof typeof VIEWS

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const view: View = show && show in VIEWS ? (show as View) : "active"
  const { rows, quotes, failed } = await getCare()
  const lists: Record<View, typeof rows> = {
    active: activeRows(rows),
    action: rows.filter((r) => NEEDS_YOU.includes(r.stage)),
    past: rows.filter((r) => PAST.includes(r.stage)),
    cancelled: rows.filter((r) => CLOSED.includes(r.stage)),
  }
  const list = lists[view]

  return (
    <>
      <Band title="Bookings">
        <p className="mt-1 text-white/75">Your care requests and bookings, from the moment you send them.</p>
        <div className="mt-5">
          <StatusTabs
            className="-mx-4 px-4 sm:-mx-6 sm:px-6"
            label="Show"
            tabs={(Object.keys(VIEWS) as View[]).map((k) => ({
              href: k === "active" ? "/account/bookings" : `/account/bookings?show=${k}`,
              label: VIEWS[k].label,
              count: lists[k].length,
              current: k === view,
              alert: k === "action",
            }))}
          />
        </div>
      </Band>

      <Lift>
        {quotes.length > 0 && (
          <FloatCard>
            <h2 className="mb-3 flex items-center gap-2.5 text-xl">
              <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-full bg-tint-marigold">
                <FileText className="size-5" />
              </span>
              {quotes.length > 1 ? "Quotes waiting for your answer" : "A quote is waiting for your answer"}
            </h2>
            <ul className="flex flex-col divide-y divide-line">
              {quotes.map((q) => (
                <li key={q.id}>
                  <Link href={`/account/quotes/${q.id}`} className="group flex min-h-14 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-bold group-hover:text-accent">{q.title}</span>
                      <span className="block text-base text-muted-foreground">
                        {formatNaira(q.price_kobo)} · open until {lagosDate(`${q.expires_on}T12:00:00+01:00`)}
                      </span>
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </FloatCard>
        )}

        {failed ? (
          <FloatCard>
            <p role="alert" className="font-bold text-destructive">
              Your bookings could not be loaded. Refresh the page.
            </p>
          </FloatCard>
        ) : list.length === 0 ? (
          <Empty
            icon={ClipboardList}
            title={rows.length === 0 ? "No bookings yet" : `Nothing under ${VIEWS[view].label.toLowerCase()}`}
            action={
              rows.length === 0 && (
                <Link href="/account/requests/new" className={buttonVariants()}>
                  Request care
                </Link>
              )
            }
          >
            {rows.length === 0 ? "When you send a request, you choose from checked caregivers who are free at your times. It shows here from then on." : VIEWS[view].empty}
          </Empty>
        ) : (
          <FloatCard>
            <h2 className="sr-only">{VIEWS[view].label}</h2>
            <CareList rows={list} />
          </FloatCard>
        )}
      </Lift>
    </>
  )
}
