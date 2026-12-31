import Link from "next/link"
import { cn } from "cn"
import { getSession } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const LINKS = [
  { key: "overview", href: "/admin", label: "Overview" },
  { key: "inbox", href: "/admin/inbox", label: "Inbox" },
  { key: "requests", href: "/admin/requests", label: "Requests" },
  { key: "quotes", href: "/admin/quotes", label: "Quotes", adminOnly: true },
  { key: "custom-care", href: "/admin/custom-care", label: "Custom care" },
  { key: "placements", href: "/admin/placements", label: "Placements" },
  { key: "bookings", href: "/admin/bookings", label: "Bookings" },
  { key: "issues", href: "/admin/issues", label: "Issues" },
  { key: "payouts", href: "/admin/payouts", label: "Payouts" },
  { key: "money", href: "/admin/money", label: "Money" },
  { key: "caregivers", href: "/admin/caregivers", label: "Caregivers" },
  { key: "waitlist", href: "/admin/waitlist", label: "Waitlist" },
  { key: "areas", href: "/admin/areas", label: "Areas" },
  { key: "settings", href: "/admin/settings", label: "Settings", adminOnly: true },
  { key: "people", href: "/admin/people", label: "People", adminOnly: true },
  { key: "audit", href: "/admin/audit", label: "Audit log", adminOnly: true },
] as const

export async function AdminNav({ current }: { current: (typeof LINKS)[number]["key"] }) {
  const isAdmin = (await getSession())?.profile.role === "admin"
  // Help chat conversations waiting for a reply, shown next to Inbox.
  const { count: waiting } = await (await createClient())
    .from("support_conversations")
    .select("id", { count: "exact", head: true })
    .eq("status", "open")
    .eq("last_sender", "visitor")
  return (
    <nav aria-label="Admin" className="mb-6">
      <ul className="flex flex-wrap gap-x-4">
        {LINKS.filter((l) => isAdmin || !("adminOnly" in l) || l.key === current).map((l) => (
          <li key={l.key}>
            <Link
              href={l.href}
              aria-current={l.key === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center underline-offset-4 hover:underline",
                l.key === current && "font-bold underline",
              )}
            >
              {l.label}
              {l.key === "inbox" && !!waiting && (
                <span className="ml-1.5 rounded-full bg-accent px-2 text-base font-bold text-white no-underline">
                  {waiting}
                  <span className="sr-only"> waiting</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
