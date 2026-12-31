"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { cn } from "cn"
import { Mark } from "@/components/brand/mark"
import { SUPPORT_ACTIVE_KEY, SUPPORT_OPEN_EVENT, type SupportTab } from "./events"
import type { MessengerProps } from "./messenger"

const load = () => import("./messenger").then((m) => ({ default: m.Messenger }))
const Messenger = dynamic(load, { ssr: false, loading: () => <LauncherButton busy /> })

/**
 * The round chat button in the corner. The messenger itself loads only when someone opens it (or
 * hovers the button), so it stays off the first page load. Browsers that already have a
 * conversation load it straight away, so our team's reply shows as a badge.
 */
export function SupportLauncher(props: Omit<MessengerProps, "initialOpen" | "initialTab">) {
  const [start, setStart] = useState<{ open: boolean; tab: SupportTab } | null>(null)

  useEffect(() => {
    if (start) return
    // Links in our emails (/?help=messages) open the chat straight away.
    const asked = new URLSearchParams(window.location.search).get("help")
    if (asked === "home" || asked === "messages" || asked === "help") return setStart({ open: true, tab: asked })
    try {
      if (window.localStorage.getItem(SUPPORT_ACTIVE_KEY)) setStart({ open: false, tab: "home" })
    } catch {
      // No storage: load on first open.
    }
    const onOpen = (e: Event) => setStart({ open: true, tab: (e as CustomEvent<{ tab?: SupportTab }>).detail?.tab ?? "home" })
    window.addEventListener(SUPPORT_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(SUPPORT_OPEN_EVENT, onOpen)
  }, [start])

  if (start) return <Messenger {...props} initialOpen={start.open} initialTab={start.tab} />
  return <LauncherButton onClick={() => setStart({ open: true, tab: "home" })} onPreload={() => void load()} />
}

export function LauncherButton({
  busy,
  open,
  unread = 0,
  onClick,
  onPreload,
}: {
  busy?: boolean
  open?: boolean
  unread?: number
  onClick?: () => void
  onPreload?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={open ? "Close the help chat" : unread ? `Open the help chat, ${unread} new ${unread === 1 ? "reply" : "replies"}` : "Open the help chat"}
      aria-expanded={!!open}
      aria-busy={busy || undefined}
      onClick={onClick}
      onPointerEnter={onPreload}
      onFocus={onPreload}
      className={cn(
        "fixed right-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+var(--tabbar,0px))] z-[80] inline-flex size-14 items-center justify-center rounded-full bg-accent text-white shadow-[0_6px_20px_rgb(31_38_41/0.22)] transition-[background-color,transform] duration-150 outline-none hover:bg-accent-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 sm:right-6 sm:bottom-[calc(1.5rem+var(--tabbar,0px))]",
        open && "max-sm:hidden",
      )}
    >
      {open ? (
        <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      ) : (
        <Mark tone="white" className={cn("size-8", busy && "motion-safe:animate-pulse")} />
      )}
      {!open && unread > 0 && (
        <span aria-hidden className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-tint-coral px-1 text-xs font-bold text-foreground ring-2 ring-surface">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  )
}
