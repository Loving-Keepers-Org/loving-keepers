"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"
import { NAV } from "./links"

// Marks the page you are on (aria-current) so it shows in the menu and screen readers announce it.
export function NavLinks({ className, linkClassName }: { className?: string; linkClassName: string }) {
  const path = usePathname()
  return (
    <ul className={className}>
      {NAV.map((l) => {
        const current = path === l.href || path.startsWith(`${l.href}/`)
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={current ? "page" : undefined}
              className={cn(linkClassName, current && "font-bold underline decoration-2 underline-offset-8")}
            >
              {l.label}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
