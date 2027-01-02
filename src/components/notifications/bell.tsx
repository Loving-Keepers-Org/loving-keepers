"use client"

import Link from "next/link"
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AlertTriangle, Bell, CalendarCheck, Check, ClipboardList, CreditCard, HeartHandshake, MessageCircle, UserRound, X, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { SUPPORT_OPEN_EVENT } from "@/components/support/events"
import { markNotificationsRead } from "@/lib/notify/feed-actions"
import type { InAppItem, Kind } from "@/lib/notify/in-app"

// The notification bell for the customer, caregiver and admin areas. One store per page holds the
// count and the latest items, so a page with two bells (the desktop menu and the phone bar) asks
// the server once. The count refreshes every minute while the tab is open, and whenever it comes
// back into view.

const POLL_MS = 60_000

type Pinned = { label: string; href: string }[]
type Store = {
  unread: number
  items: InAppItem[] | null
  loading: boolean
  home: string
  pinned: Pinned
  load: () => Promise<void>
  markRead: (ids?: string[]) => void
}
const Ctx = createContext<Store | null>(null)

export function NotificationsProvider({ initialUnread, home, pinned = [], children }: { initialUnread: number; home: string; pinned?: Pinned; children: React.ReactNode }) {
  const [unread, setUnread] = useState(initialUnread)
  const [items, setItems] = useState<InAppItem[] | null>(null)
  const [loading, setLoading] = useState(false)

  const fetchFeed = useCallback(async (countOnly: boolean) => {
    try {
      const res = await fetch(`/api/notifications${countOnly ? "?count=1" : ""}`, { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as { unread: number; items: InAppItem[] | null }
      setUnread(data.unread)
      if (data.items) setItems(data.items)
    } catch {
      // Offline: keep what we have.
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    await fetchFeed(false)
    setLoading(false)
  }, [fetchFeed])

  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && fetchFeed(true)
    const timer = window.setInterval(tick, POLL_MS)
    document.addEventListener("visibilitychange", tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [fetchFeed])

  const markRead = useCallback((ids?: string[]) => {
    setItems((list) => list?.map((n) => (!ids || ids.includes(n.id) ? { ...n, unread: false } : n)) ?? list)
    setUnread((u) => (ids ? Math.max(0, u - ids.length) : 0))
    void markNotificationsRead(ids).then(() => fetchFeed(true))
  }, [fetchFeed])

  return <Ctx.Provider value={{ unread, items, loading, home, pinned, load, markRead }}>{children}</Ctx.Provider>
}

const ICON: Record<Kind, { icon: LucideIcon; tint: string }> = {
  booking: { icon: CalendarCheck, tint: "bg-primary/10 text-primary" },
  visit: { icon: ClipboardList, tint: "bg-primary/10 text-primary" },
  payment: { icon: CreditCard, tint: "bg-[#eef0e4] text-[#5b6b1f]" },
  message: { icon: MessageCircle, tint: "bg-[#e4eef5] text-[#2b5d7d]" },
  account: { icon: UserRound, tint: "bg-mist text-muted-foreground" },
  alert: { icon: AlertTriangle, tint: "bg-destructive/10 text-destructive" },
  care: { icon: HeartHandshake, tint: "bg-[#f7ebe4] text-[#8a4b2a]" },
}

const LAGOS_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" })
const TIME = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" })
const DATE = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short" })

function dayOf(iso: string) {
  const d = LAGOS_DAY.format(new Date(iso))
  const today = LAGOS_DAY.format(new Date())
  const yesterday = LAGOS_DAY.format(new Date(Date.now() - 86_400_000))
  return d === today ? "Today" : d === yesterday ? "Yesterday" : "Earlier"
}
const stamp = (iso: string) => (dayOf(iso) === "Earlier" ? DATE.format(new Date(iso)) : TIME.format(new Date(iso)))

/** Follows a notification: marks it read and opens the page (or the chat) it's about. */
function useOpen(onDone?: () => void) {
  const store = useContext(Ctx)!
  const router = useRouter()
  return (n: InAppItem, e: React.MouseEvent) => {
    if (n.unread) store.markRead([n.id])
    onDone?.()
    if (n.chat) {
      e.preventDefault()
      window.dispatchEvent(new CustomEvent(SUPPORT_OPEN_EVENT, { detail: { tab: "messages" } }))
      return
    }
    if (e.metaKey || e.ctrlKey) return
    e.preventDefault()
    router.push(n.href)
  }
}

export function NotificationRow({ n, onOpen, compact = false }: { n: InAppItem; onOpen: (n: InAppItem, e: React.MouseEvent) => void; compact?: boolean }) {
  const { icon: Icon, tint } = ICON[n.kind]
  return (
    <li className={cn("relative flex gap-3 rounded-xl hover:bg-mist/70", compact ? "p-3" : "p-4", n.unread && "bg-primary/[0.05]")}>
      <span aria-hidden className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full", tint)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 pr-3">
        <div className="flex items-baseline gap-2">
          <Link href={n.href} onClick={(e) => onOpen(n, e)} className={cn("flex-1 leading-snug after:absolute after:inset-0 focus-visible:outline-none", n.unread ? "font-bold" : "font-semibold")}>
            {n.unread && <span className="sr-only">Unread: </span>}
            {n.title}
          </Link>
          <time dateTime={n.at} className="shrink-0 text-sm text-muted-foreground">{stamp(n.at)}</time>
        </div>
        {n.body && <p className={cn("mt-0.5 text-muted-foreground", compact && "line-clamp-2 text-[0.95rem]")}>{n.body}</p>}
        <Link
          href={n.href}
          onClick={(e) => onOpen(n, e)}
          tabIndex={-1}
          className="relative z-10 mt-2 inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-sm font-bold ring-1 ring-input hover:bg-mist"
        >
          {n.action}
        </Link>
      </div>
      {n.unread && <span aria-hidden className="absolute top-5 right-2.5 size-2 rounded-full bg-primary" />}
    </li>
  )
}

export function NotificationGroups({ items, onOpen, compact = false }: { items: InAppItem[]; onOpen: (n: InAppItem, e: React.MouseEvent) => void; compact?: boolean }) {
  return (
    <>
      {(["Today", "Yesterday", "Earlier"] as const).map((d) => {
        const list = items.filter((n) => dayOf(n.at) === d)
        if (!list.length) return null
        return (
          <section key={d} aria-label={d}>
            <h3 className="px-3 pt-3 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">{d}</h3>
            <ul className="flex flex-col gap-0.5">{list.map((n) => <NotificationRow key={n.id} n={n} onOpen={onOpen} compact={compact} />)}</ul>
          </section>
        )
      })}
    </>
  )
}

/**
 * The bell and its panel. `place`: "menu" opens beside the desktop side menu, "bar" drops down
 * under a phone top bar, "header" drops down from a top-right button.
 */
export function NotificationBell({ place, tone = "light" }: { place: "menu" | "bar" | "header"; tone?: "light" | "dark" }) {
  const store = useContext(Ctx)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<"all" | "unread">("all")
  const wrap = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const path = usePathname()
  const close = useCallback((focus = false) => {
    setOpen(false)
    if (focus) button.current?.focus()
  }, [])
  const onOpen = useOpen(() => close())

  useEffect(() => close(), [path, close])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(true)
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && close()
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onDown)
    panel.current?.focus()
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onDown)
    }
  }, [open, close])

  if (!store) return null
  const { unread, items, loading, home, pinned, load, markRead } = store
  const shown = (items ?? []).filter((n) => tab === "all" || n.unread)

  return (
    <div ref={wrap} className={cn(place !== "bar" && "relative")}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => {
          if (!open) void load()
          setOpen((v) => !v)
        }}
        className={cn(
          "relative inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-offset-2",
          tone === "dark" ? "text-white hover:bg-white/10 focus-visible:outline-white" : "text-foreground hover:bg-mist focus-visible:outline-ring",
          open && (tone === "dark" ? "bg-white/15" : "bg-mist"),
        )}
      >
        <Bell aria-hidden className="size-5" />
        {unread > 0 && (
          <span aria-hidden className={cn("absolute top-1 right-1 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 font-bold text-white ring-2", tone === "dark" ? "ring-sidebar" : "ring-card")}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          className={cn(
            "z-50 flex max-h-[min(640px,calc(100dvh-5rem))] flex-col rounded-2xl bg-surface text-foreground shadow-[0_20px_50px_rgb(31_38_41/0.2)] ring-1 ring-line focus:outline-none",
            // Fixed, so the sidebar (which scrolls and clips) doesn't cut it off.
            place === "menu" && "fixed top-4 left-[17.75rem] w-[400px]",
            place === "header" && "absolute top-full right-0 mt-2 w-[min(400px,calc(100vw-2rem))]",
            place === "bar" && "absolute inset-x-2 top-full mt-1",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-4">
            <h2 className="font-heading text-xl font-extrabold">Notifications</h2>
            <div className="flex items-center gap-1">
              {unread > 0 && (
                <button type="button" onClick={() => markRead()} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary hover:bg-mist">
                  <Check aria-hidden className="size-4" /> Mark all read
                </button>
              )}
              <button type="button" onClick={() => close(true)} aria-label="Close notifications" className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-mist">
                <X aria-hidden className="size-5" />
              </button>
            </div>
          </div>
          <div role="tablist" aria-label="Show" className="mx-4 mt-3 inline-flex self-start rounded-full bg-mist p-1 text-sm font-bold">
            {(["all", "unread"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("min-h-8 rounded-full px-3", tab === t ? "bg-surface shadow-sm" : "text-muted-foreground")}>
                {t === "all" ? "All" : `Unread${unread ? ` · ${unread}` : ""}`}
              </button>
            ))}
          </div>

          {pinned.length > 0 && (
            <div className="mx-4 mt-3 flex flex-wrap gap-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <span className="w-full text-xs font-bold tracking-wide text-amber-900 uppercase">Waiting on the team</span>
              {pinned.map((p) => (
                <Link key={p.href} href={p.href} onClick={() => close()} className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-sm font-bold ring-1 ring-amber-300 hover:bg-amber-100">
                  {p.label}
                </Link>
              ))}
            </div>
          )}

          <div className="mt-1 min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-busy={loading && !items}>
            {!items ? (
              <p className="p-6 text-center text-muted-foreground">Loading…</p>
            ) : shown.length ? (
              <NotificationGroups items={shown} onOpen={onOpen} compact />
            ) : (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Bell className="size-6" /></span>
                <p className="mt-3 font-bold">{tab === "unread" ? "You're all caught up" : "Nothing here yet"}</p>
                <p className="mt-1 text-muted-foreground">Updates about your bookings, payments and messages appear here.</p>
              </div>
            )}
          </div>
          <Link href={`${home}/notifications`} onClick={() => close()} className="block border-t border-line p-3 text-center font-bold text-primary hover:bg-mist/60">
            See all notifications
          </Link>
        </div>
      )}
    </div>
  )
}

/** The full list on /…/notifications, with the same rows and actions as the panel. */
export function NotificationsPage({ items }: { items: InAppItem[] }) {
  const store = useContext(Ctx)
  const [list, setList] = useState(items)
  const open = useOpen()
  const router = useRouter()
  const unread = list.filter((n) => n.unread).length
  const onOpen = (n: InAppItem, e: React.MouseEvent) => {
    setList((l) => l.map((x) => (x.id === n.id ? { ...x, unread: false } : x)))
    open(n, e)
  }
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl sm:text-4xl">Notifications</h1>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => {
              setList((l) => l.map((x) => ({ ...x, unread: false })))
              store?.markRead()
              router.refresh()
            }}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-bold text-primary hover:bg-mist"
          >
            <Check aria-hidden className="size-4" /> Mark all read
          </button>
        )}
      </div>
      <div className="mt-4 max-w-3xl rounded-2xl bg-card p-2 ring-1 ring-line">
        {list.length ? (
          <NotificationGroups items={list} onOpen={onOpen} />
        ) : (
          <p className="p-8 text-center text-muted-foreground">Nothing here yet. Updates about your bookings, payments and messages appear here.</p>
        )}
      </div>
    </div>
  )
}
