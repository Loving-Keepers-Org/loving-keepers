"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { cn } from "cn"

const TABS = [
  { href: "/admin/finance", label: "Overview" },
  { href: "/admin/finance/ledger", label: "Ledger" },
  { href: "/admin/finance/entries", label: "Expenses and other money" },
  { href: "/admin/finance/caregivers", label: "Caregiver statements" },
]

/** The finance sections. The period travels with you between them. */
export function FinanceTabs() {
  const path = usePathname()
  const sp = useSearchParams()
  const keep = new URLSearchParams(["period", "from", "to"].flatMap((k) => (sp.get(k) ? [[k, sp.get(k)!]] : []))).toString()
  return (
    <nav aria-label="Finance" className="-mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      <ul className="flex w-max gap-1 border-b border-line lg:w-auto">
        {TABS.map((t) => {
          const current = t.href === "/admin/finance" ? path === t.href : path.startsWith(t.href)
          return (
            <li key={t.href}>
              <Link
                href={keep ? `${t.href}?${keep}` : t.href}
                aria-current={current ? "page" : undefined}
                className={cn("-mb-px inline-flex min-h-11 items-center border-b-2 px-3 whitespace-nowrap", current ? "border-accent font-bold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
