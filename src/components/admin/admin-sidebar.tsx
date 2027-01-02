"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Banknote,
  Briefcase,
  CalendarCheck,
  ClipboardList,
  FileText,
  HandHeart,
  History,
  Inbox,
  Landmark,
  LayoutDashboard,
  ListOrdered,
  MapPin,
  Newspaper,
  Menu,
  Settings,
  ShieldAlert,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"
import { Wordmark } from "@/components/brand/wordmark"
import { NotificationBell, NotificationsProvider } from "@/components/notifications/bell"

type NavLink = { href: string; label: string; icon: LucideIcon }

const GROUPS: { title: string; links: NavLink[] }[] = [
  {
    title: "Today",
    links: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      { href: "/admin/inbox", label: "Inbox", icon: Inbox },
      { href: "/admin/issues", label: "Issues", icon: ShieldAlert },
    ],
  },
  {
    title: "Care",
    links: [
      { href: "/admin/requests", label: "Requests", icon: ClipboardList },
      { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
      { href: "/admin/quotes", label: "Quotes", icon: FileText },
      { href: "/admin/custom-care", label: "Custom care", icon: HandHeart },
      { href: "/admin/placements", label: "Placements", icon: Briefcase },
    ],
  },
  {
    title: "Money",
    links: [
      { href: "/admin/finance", label: "Finance", icon: Landmark },
      { href: "/admin/payouts", label: "Payouts", icon: Banknote },
      { href: "/admin/money", label: "Paystack checks", icon: Wallet },
    ],
  },
  {
    title: "People",
    links: [
      { href: "/admin/caregivers", label: "Caregivers", icon: Users },
      { href: "/admin/people", label: "People", icon: UserCog },
      { href: "/admin/waitlist", label: "Waitlist", icon: ListOrdered },
    ],
  },
  {
    title: "Setup",
    links: [
      { href: "/admin/areas", label: "Areas", icon: MapPin },
      { href: "/admin/blog", label: "Blog", icon: Newspaper },
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/audit", label: "Audit log", icon: History },
    ],
  },
]

const ALL = GROUPS.flatMap((g) => g.links.map((l) => ({ ...l, group: g.title })))

/** The section a path belongs to: the longest link it starts with. */
function sectionFor(path: string) {
  return ALL.filter((l) => path === l.href || (l.href !== "/admin" && path.startsWith(`${l.href}/`))).sort((a, b) => b.href.length - a.href.length)[0] ?? ALL[0]
}

type Counts = { inbox: number; issues: number; requests: number }

function Nav({ current, counts }: { current: string; counts: Counts }) {
  const badge: Record<string, number> = { "/admin/inbox": counts.inbox, "/admin/issues": counts.issues, "/admin/requests": counts.requests }
  return (
    <nav aria-label="Admin" className="flex flex-col gap-6">
      {GROUPS.map((g) => (
        <div key={g.title}>
          <p className="px-3 pb-1.5 text-xs font-bold tracking-[0.12em] text-white/50 uppercase">{g.title}</p>
          <ul className="flex flex-col gap-0.5">
            {g.links.map((l) => {
              const on = l.href === current
              const n = badge[l.href] ?? 0
              const Icon = l.icon
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-white",
                      on && "bg-white/15 font-bold text-white before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-tint-marigold",
                    )}
                  >
                    <Icon aria-hidden className="size-5 shrink-0" />
                    <span className="flex-1">{l.label}</span>
                    {n > 0 && (
                      <span className="min-w-6 rounded-full bg-tint-marigold px-1.5 text-center text-sm font-bold text-foreground tabular-nums">
                        {n}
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
    </nav>
  )
}

function Panel({ current, counts, name, role, signOut, onClose }: { current: string; counts: Counts; name: string; role: string; signOut: React.ReactNode; onClose?: () => void }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")
  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
        <Wordmark href="/admin" tone="white" className="text-lg" />
        {onClose && (
          <button type="button" onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Close menu">
            <X aria-hidden className="size-6" />
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-3 pt-2 pb-6">
        <Nav current={current} counts={counts} />
      </div>
      <div className="flex shrink-0 items-center gap-3 border-t border-white/10 px-5 py-4">
        <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-tint-sky font-bold text-foreground">
          {initials || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{name || "Staff member"}</span>
          <span className="block text-sm text-white/60">{role}</span>
        </span>
        {signOut}
      </div>
    </div>
  )
}

const dateLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" })

/** The admin app frame: a fixed sidebar on wide screens, a drawer on phones, and a top bar. */
export function AdminChrome({ name, role, counts, unread, signOut, children }: { name: string; role: string; counts: Counts; unread: number; signOut: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname()
  const section = sectionFor(path)
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [open])

  const pinned = [
    ...(counts.issues ? [{ label: `${counts.issues} open ${counts.issues === 1 ? "issue" : "issues"}`, href: "/admin/issues" }] : []),
    ...(counts.inbox ? [{ label: `${counts.inbox} ${counts.inbox === 1 ? "chat" : "chats"} waiting`, href: "/admin/inbox" }] : []),
  ]

  return (
    <NotificationsProvider initialUnread={unread} home="/admin" pinned={pinned}>
    <div className="min-h-dvh bg-bg lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <Panel current={section.href} counts={counts} name={name} role={role} signOut={signOut} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} className="absolute inset-0 bg-foreground/50" />
          <div className="relative h-full w-[min(18rem,85vw)] shadow-2xl">
            <Panel current={section.href} counts={counts} name={name} role={role} signOut={signOut} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-6 lg:px-10">
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="-ml-1 inline-flex size-11 items-center justify-center rounded-lg hover:bg-mist lg:hidden">
          <Menu aria-hidden className="size-6" />
        </button>
        <p className="min-w-0 flex-1 truncate">
          <span className="hidden text-muted-foreground sm:inline">{section.group} / </span>
          <span className="font-bold">{section.label}</span>
        </p>
        <span className="hidden text-muted-foreground md:inline">{dateLabel.format(new Date())}</span>
        <NotificationBell place="header" />
      </header>

      <main className="px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
    </NotificationsProvider>
  )
}
