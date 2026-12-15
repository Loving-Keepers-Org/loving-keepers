import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import type { BookingStatus } from "@/lib/family/booking"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Bookings | Loving Keepers admin" }

const FILTERS: { key: BookingStatus; label: string }[] = [
  { key: "awaiting_payment", label: "Not paid yet" },
  { key: "confirmed", label: "Confirmed" },
  { key: "in_progress", label: "In progress" },
  { key: "review_window", label: "Finished" },
  { key: "issue_raised", label: "Problem raised" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
]

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { status: raw } = await searchParams
  const status = FILTERS.find((f) => f.key === raw)?.key ?? "confirmed"
  const upcoming = status === "awaiting_payment" || status === "confirmed" || status === "in_progress"

  const supabase = await createClient()
  const [{ data: rows, error }, ...counts] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, start_at, end_at, service_kobo, care_recipients(name), booking_requests(services(name)), caregivers(profiles!caregivers_profile_id_fkey(full_name))")
      .eq("status", status)
      .order("start_at", { ascending: upcoming })
      .limit(100),
    ...FILTERS.map((f) => supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", f.key)),
  ])

  return (
    <>
      <AdminNav current="bookings" />
      <h1 className="text-3xl">Bookings</h1>
      <nav aria-label="Booking status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f, i) => (
            <li key={f.key}>
              <Link
                href={`/admin/bookings?status=${f.key}`}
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
          {rows.map((b) => (
            <li key={b.id}>
              <Link
                href={`/admin/bookings/${b.id}`}
                className="flex flex-col gap-1 rounded-xl bg-card p-5 ring-1 ring-border hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring"
              >
                <span className="text-lg font-bold">
                  {b.booking_requests?.services?.name ?? "Care"} for {b.care_recipients?.name ?? "a client"}
                </span>
                <span className="text-base text-muted-foreground">
                  {lagosDateTime(b.start_at)} · {b.caregivers?.profiles?.full_name ?? "Caregiver"} · {formatNaira(b.service_kobo)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
