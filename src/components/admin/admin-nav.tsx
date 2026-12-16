import Link from "next/link"
import { cn } from "cn"
import { getSession } from "@/lib/auth/session"

const LINKS = [
  { key: "overview", href: "/admin", label: "Overview" },
  { key: "requests", href: "/admin/requests", label: "Requests" },
  { key: "bookings", href: "/admin/bookings", label: "Bookings" },
  { key: "issues", href: "/admin/issues", label: "Issues" },
  { key: "payouts", href: "/admin/payouts", label: "Payouts" },
  { key: "money", href: "/admin/money", label: "Money" },
  { key: "caregivers", href: "/admin/caregivers", label: "Caregivers" },
  { key: "settings", href: "/admin/settings", label: "Settings", adminOnly: true },
  { key: "people", href: "/admin/people", label: "People", adminOnly: true },
  { key: "audit", href: "/admin/audit", label: "Audit log", adminOnly: true },
] as const

export async function AdminNav({ current }: { current: (typeof LINKS)[number]["key"] }) {
  const isAdmin = (await getSession())?.profile.role === "admin"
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
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
