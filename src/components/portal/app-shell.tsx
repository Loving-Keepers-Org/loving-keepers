"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Banknote, CalendarClock, CalendarDays, Home, Inbox, Plus, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { Wordmark } from "@/components/brand/wordmark"

// The frame for the family and caregiver areas: a top bar with the main sections on wide screens,
// and a tab bar along the bottom on phones, where caregivers mostly use the app.

const ICONS = { home: Home, offers: Inbox, today: CalendarClock, earnings: Banknote, week: CalendarDays, plus: Plus } satisfies Record<string, LucideIcon>

export type AppTab = { href: string; label: string; icon: keyof typeof ICONS; badge?: number }

function isOn(path: string, href: string, home: string) {
  return href === home ? path === home : path === href || path.startsWith(`${href}/`)
}

export function AppShell({
  home,
  name,
  tabs,
  action,
  signOut,
  children,
}: {
  home: string
  name: string
  tabs: AppTab[]
  /** A main button in the top bar, such as "Request care". */
  action?: { href: string; label: string }
  signOut: React.ReactNode
  children: React.ReactNode
}) {
  const path = usePathname()
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")
  const bar = tabs.length > 1

  return (
    <div className={cn("flex min-h-dvh flex-col bg-bg", bar && "max-lg:[--tabbar:4.25rem]")}>
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-4 px-4 sm:px-6">
          <Wordmark href={home} className="text-lg" />
          {bar && (
            <nav aria-label="Main" className="ml-4 hidden lg:block">
              <ul className="flex gap-1">
                {tabs.map((t) => {
                  const on = isOn(path, t.href, home)
                  return (
                    <li key={t.href}>
                      <Link
                        href={t.href}
                        aria-current={on ? "page" : undefined}
                        className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-mist", on ? "bg-tint-sky font-bold" : "text-muted-foreground hover:text-foreground")}
                      >
                        {t.label}
                        {!!t.badge && <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-xs font-bold text-white">{t.badge}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            {action && (
              <Link href={action.href} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 font-bold whitespace-nowrap text-white hover:bg-accent-hover">
                <Plus aria-hidden className="size-5" />
                <span className="sm:hidden">{action.label.split(" ")[0]}</span>
                <span className="hidden sm:inline">{action.label}</span>
              </Link>
            )}
            <details className="group relative">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full p-1 pr-1 hover:bg-mist sm:pr-3 [&::-webkit-details-marker]:hidden" aria-label={`Account menu for ${name}`}>
                <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-full bg-tint-sky font-bold">
                  {initials || "?"}
                </span>
                <span className="hidden max-w-40 truncate sm:inline">{name}</span>
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-surface p-2 shadow-[0_16px_40px_rgb(31_38_41/0.16)] ring-1 ring-line">
                <p className="truncate px-3 py-2 font-bold">{name}</p>
                {signOut}
              </div>
            </details>
          </div>
        </div>
      </header>

      <main className={cn("mx-auto w-full max-w-5xl flex-1 px-4 pt-6 sm:px-6 lg:pt-8", bar ? "pb-28 lg:pb-16" : "pb-16")}>{children}</main>

      {bar && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <ul className="mx-auto flex h-17 max-w-lg">
            {tabs.map((t) => {
              const on = isOn(path, t.href, home)
              const Icon = ICONS[t.icon]
              return (
                <li key={t.href} className="flex-1">
                  <Link href={t.href} aria-current={on ? "page" : undefined} className={cn("relative flex h-full flex-col items-center justify-center gap-0.5 text-[0.8125rem]", on ? "font-bold text-accent" : "text-muted-foreground")}>
                    <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-full transition-colors", on && "bg-tint-sky")}>
                      <Icon aria-hidden className="size-5" />
                      {!!t.badge && <span className="absolute -top-1 right-1.5 min-w-4.5 rounded-full bg-destructive px-1 text-center text-[0.7rem] leading-4.5 font-bold text-white">{t.badge}</span>}
                    </span>
                    {t.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </div>
  )
}
