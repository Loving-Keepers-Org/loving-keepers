"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, Menu } from "lucide-react"
import { cn } from "cn"

type NavLink = { href: string; label: string }

const GROUPS: { title: string; links: NavLink[] }[] = [
  {
    title: "Today",
    links: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/inbox", label: "Inbox" },
      { href: "/admin/issues", label: "Issues" },
    ],
  },
  {
    title: "Care",
    links: [
      { href: "/admin/requests", label: "Requests" },
      { href: "/admin/bookings", label: "Bookings" },
      { href: "/admin/quotes", label: "Quotes" },
      { href: "/admin/custom-care", label: "Custom care" },
      { href: "/admin/placements", label: "Placements" },
    ],
  },
  {
    title: "Money",
    links: [
      { href: "/admin/payouts", label: "Payouts" },
      { href: "/admin/money", label: "Money" },
    ],
  },
  {
    title: "People",
    links: [
      { href: "/admin/caregivers", label: "Caregivers" },
      { href: "/admin/people", label: "People" },
      { href: "/admin/waitlist", label: "Waitlist" },
    ],
  },
  {
    title: "Setup",
    links: [
      { href: "/admin/areas", label: "Areas" },
      { href: "/admin/settings", label: "Settings" },
      { href: "/admin/audit", label: "Audit log" },
    ],
  },
]

const ALL = GROUPS.flatMap((g) => g.links)

/** The section a path belongs to: the longest link it starts with. */
function currentHref(path: string) {
  return ALL.filter((l) => path === l.href || (l.href !== "/admin" && path.startsWith(`${l.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "/admin"
}

function Links({ waiting, current, columns }: { waiting: number; current: string; columns?: boolean }) {
  return (
    <div className={columns ? "grid grid-cols-2 gap-x-2 gap-y-4" : "flex flex-col gap-5"}>
      {GROUPS.map((g) => (
        <div key={g.title}>
          <p className="px-3 pb-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">{g.title}</p>
          <ul className="flex flex-col">
            {g.links.map((l) => {
              const on = l.href === current
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={on ? "page" : undefined}
                    className={cn("flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 hover:bg-mist", on && "bg-tint-sky font-bold hover:bg-tint-sky")}
                  >
                    {l.label}
                    {l.href === "/admin/inbox" && waiting > 0 && (
                      <span className="rounded-full bg-accent px-2 text-sm font-bold text-accent-foreground">
                        {waiting}
                        <span className="sr-only"> waiting</span>
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Admin navigation: a grouped sidebar on wide screens, a menu that opens below the header on phones. */
export function AdminSidebar({ waiting }: { waiting: number }) {
  const path = usePathname()
  const current = currentHref(path)
  const label = ALL.find((l) => l.href === current)?.label ?? "Overview"
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [path])

  return (
    <>
      <nav aria-label="Admin" className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface px-4 font-bold ring-1 ring-line"
        >
          <Menu aria-hidden className="size-5" />
          <span className="flex-1 text-left">
            <span className="sr-only">Admin menu, now on </span>
            {label}
          </span>
          {waiting > 0 && current !== "/admin/inbox" && (
            <span className="rounded-full bg-accent px-2 text-sm text-accent-foreground">
              {waiting}
              <span className="sr-only"> waiting in the inbox</span>
            </span>
          )}
          <ChevronDown aria-hidden className={cn("size-5 transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <div id="admin-menu" className="mt-2 rounded-xl bg-surface p-3 ring-1 ring-line">
            <Links waiting={waiting} current={current} columns />
          </div>
        )}
      </nav>
      <nav aria-label="Admin" className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] overflow-y-auto lg:block">
        <Links waiting={waiting} current={current} />
      </nav>
    </>
  )
}
