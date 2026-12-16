import Link from "next/link"
import { cn } from "cn"

const LINKS = [
  { key: "overview", href: "/admin", label: "Overview" },
  { key: "requests", href: "/admin/requests", label: "Requests" },
  { key: "bookings", href: "/admin/bookings", label: "Bookings" },
  { key: "payouts", href: "/admin/payouts", label: "Payouts" },
  { key: "money", href: "/admin/money", label: "Money" },
  { key: "caregivers", href: "/admin/caregivers", label: "Caregivers" },
] as const

export function AdminNav({ current }: { current: (typeof LINKS)[number]["key"] }) {
  return (
    <nav aria-label="Admin" className="mb-6">
      <ul className="flex flex-wrap gap-x-4">
        {LINKS.map((l) => (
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
