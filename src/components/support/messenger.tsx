"use client"

import { Menu } from "@base-ui/react/menu"
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CalendarCheck,
  ChevronRight,
  Download,
  Ellipsis,
  HeartHandshake,
  Home,
  Maximize2,
  MessageCircle,
  Minimize2,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { Mark } from "@/components/brand/mark"
import {
  GUEST_HEADER,
  MAX_MESSAGE,
  TOPIC_CHOICE,
  TOPICS,
  guestToken,
  type Topic,
  type VisitorConversation,
  type VisitorMessage,
} from "@/lib/support/shared"
import { SUPPORT_ACTIVE_KEY, SUPPORT_OPEN_EVENT, type SupportTab } from "./events"
import { LauncherButton } from "./launcher"

export type HelpGroup = { title: string; items: { q: string; a: React.ReactNode }[] }
export type QuickLink = { href: string; label: string }

export type MessengerProps = {
  help: HelpGroup[]
  links: QuickLink[]
  initialOpen: boolean
  initialTab: SupportTab
}

type Thread = { kind: "new" } | { kind: "open"; id: string }
type HelpView = { group: number | null; item: number | null }

const FIELD =
  "min-h-11 w-full rounded-xl bg-surface px-3.5 text-base ring-1 ring-line outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-accent"
const ICON_BUTTON =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring"

export function Messenger({ help, links, initialOpen, initialTab }: MessengerProps) {
  const pathname = usePathname()
  const [open, setOpen] = useState(initialOpen)
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab] = useState<SupportTab>(initialTab)
  const [token, setToken] = useState("")
  const [signedIn, setSignedIn] = useState(false)
  const [firstName, setFirstName] = useState<string | null>(null)
  const [conversations, setConversations] = useState<VisitorConversation[]>([])
  const [loaded, setLoaded] = useState(false)
  const [thread, setThread] = useState<Thread | null>(null)
  const [messages, setMessages] = useState<VisitorMessage[]>([])
  const [topic, setTopic] = useState<Topic | null>(null)
  const [guest, setGuest] = useState({ name: "", email: "" })
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState<string | null>(null)
  const [helpQuery, setHelpQuery] = useState("")
  const [helpView, setHelpView] = useState<HelpView>({ group: null, item: null })
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const headers = useCallback((): HeadersInit => ({ "Content-Type": "application/json", [GUEST_HEADER]: token }), [token])
  const unread = conversations.reduce((n, c) => n + c.unread, 0)
  const activeId = thread?.kind === "open" ? thread.id : null
  const active = conversations.find((c) => c.id === activeId) ?? null

  useEffect(() => setToken(guestToken()), [])

  // "Contact us" buttons elsewhere on the page.
  useEffect(() => {
    const onOpen = (e: Event) => {
      setTab((e as CustomEvent<{ tab?: SupportTab }>).detail?.tab ?? "home")
      setThread(null)
      setOpen(true)
    }
    window.addEventListener(SUPPORT_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(SUPPORT_OPEN_EVENT, onOpen)
  }, [])

  // Escape closes; focus moves into the panel when it opens.
  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const loadConversations = useCallback(async () => {
    if (!token) return
    try {
      const res = await fetch("/api/support/conversations", { headers: headers(), cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as { conversations: VisitorConversation[]; signedIn: boolean; firstName: string | null }
      setConversations(data.conversations)
      setSignedIn(data.signedIn)
      setFirstName(data.firstName)
      try {
        if (data.conversations.length) window.localStorage.setItem(SUPPORT_ACTIVE_KEY, "1")
      } catch {}
    } finally {
      setLoaded(true)
    }
  }, [token, headers])

  const loadThread = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/support/conversations/${id}`, { headers: headers(), cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as { conversation: VisitorConversation; messages: VisitorMessage[] }
      setMessages(data.messages)
      setConversations((list) => list.map((c) => (c.id === id ? data.conversation : c)))
    },
    [headers],
  )

  // Conversations: every 15 seconds while open, every minute in the background (for the badge).
  useEffect(() => {
    if (!token) return
    void loadConversations()
    const timer = setInterval(() => void loadConversations(), open ? 15_000 : 60_000)
    return () => clearInterval(timer)
  }, [token, open, loadConversations])

  // The open conversation: every 6 seconds, so replies show up while the visitor waits.
  useEffect(() => {
    if (!open || !activeId) return
    void loadThread(activeId)
    const timer = setInterval(() => void loadThread(activeId), 6_000)
    return () => clearInterval(timer)
  }, [open, activeId, loadThread])

  function openThread(id: string) {
    setTab("messages")
    setMessages([])
    setError(null)
    setSearch(null)
    setThread({ kind: "open", id })
  }

  function startNew() {
    setTab("messages")
    setMessages([])
    setTopic(null)
    setDraft("")
    setError(null)
    setSearch(null)
    setThread({ kind: "new" })
  }

  async function send() {
    const body = draft.trim()
    if (!body || sending || !token) return
    if (thread?.kind === "new" && !topic) return
    if (thread?.kind === "new" && !signedIn && !guest.name.trim()) {
      setError("Tell us your name, so the coordinator knows who they're talking to")
      return
    }
    setSending(true)
    setError(null)
    try {
      if (thread?.kind === "new") {
        const res = await fetch("/api/support/conversations", {
          method: "POST",
          headers: headers(),
          body: JSON.stringify({ body, topic, guestName: guest.name.trim(), guestEmail: guest.email.trim(), page: pathname }),
        })
        const data = (await res.json().catch(() => ({}))) as { conversation?: VisitorConversation; error?: string }
        if (!res.ok || !data.conversation) return setError(data.error ?? "Your message could not be sent. Try again.")
        setDraft("")
        try {
          window.localStorage.setItem(SUPPORT_ACTIVE_KEY, "1")
        } catch {}
        setConversations((list) => [data.conversation!, ...list])
        setThread({ kind: "open", id: data.conversation.id })
      } else if (thread?.kind === "open") {
        const res = await fetch(`/api/support/conversations/${thread.id}`, { method: "POST", headers: headers(), body: JSON.stringify({ body }) })
        const data = (await res.json().catch(() => ({}))) as { message?: VisitorMessage; error?: string }
        if (!res.ok || !data.message) return setError(data.error ?? "Your message could not be sent. Try again.")
        setDraft("")
        setMessages((list) => [...list, data.message!])
        void loadConversations()
      }
    } catch {
      setError("You seem to be offline. Check your connection and try again.")
    } finally {
      setSending(false)
    }
  }

  function downloadTranscript() {
    const who = (m: VisitorMessage) => (m.sender === "visitor" ? "You" : m.sender === "staff" ? `${m.staffName ?? "Coordinator"} (Loving Keepers)` : "Loving Keepers")
    const text = messages.map((m) => `[${new Date(m.createdAt).toLocaleString("en-GB")}] ${who(m)}:\n${m.body}`).join("\n\n")
    const url = URL.createObjectURL(new Blob([text || "No messages yet."], { type: "text/plain;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `loving-keepers-chat-${new Date().toISOString().slice(0, 10)}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const inThread = tab === "messages" && thread !== null
  const inHelpDetail = tab === "help" && helpView.group !== null

  return (
    <>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={cn(
            "fixed inset-0 z-[80] flex flex-col overflow-hidden bg-background outline-none sm:inset-auto sm:right-6 sm:bottom-24 sm:rounded-3xl sm:shadow-[0_2px_6px_rgb(31_38_41/0.08),0_20px_50px_rgb(31_38_41/0.18)] sm:ring-1 sm:ring-line",
            expanded ? "sm:h-[min(46rem,calc(100dvh-8rem))] sm:w-[min(36rem,calc(100vw-3rem))]" : "sm:h-[min(40rem,calc(100dvh-8rem))] sm:w-[24.5rem]",
          )}
        >
          {inThread ? (
            <ThreadHeader
              titleId={titleId}
              expanded={expanded}
              canSearch={thread.kind === "open" && messages.length > 0}
              onBack={() => setThread(null)}
              onClose={() => setOpen(false)}
              onExpand={() => setExpanded((v) => !v)}
              onSearch={() => setSearch((s) => (s === null ? "" : null))}
              onDownload={downloadTranscript}
            />
          ) : tab === "home" ? (
            <HomeHeader titleId={titleId} name={firstName} onClose={() => setOpen(false)} />
          ) : (
            <PlainHeader
              titleId={titleId}
              title={tab === "messages" ? "Messages" : inHelpDetail ? help[helpView.group!]?.title ?? "Help" : "Help"}
              onBack={inHelpDetail ? () => setHelpView(helpView.item !== null ? { ...helpView, item: null } : { group: null, item: null }) : undefined}
              onClose={() => setOpen(false)}
            />
          )}

          <div className="flex min-h-0 flex-1 flex-col">
            {tab === "home" && (
              <HomeTab
                recent={conversations[0] ?? null}
                links={links}
                onStart={startNew}
                onOpen={openThread}
                onSearch={(q) => {
                  setHelpQuery(q)
                  setHelpView({ group: null, item: null })
                  setTab("help")
                }}
              />
            )}
            {tab === "messages" && !thread && <MessagesTab conversations={conversations} loaded={loaded} onOpen={openThread} onStart={startNew} />}
            {inThread && (
              <ThreadView
                isNew={thread.kind === "new"}
                closed={active?.status === "closed"}
                messages={messages}
                search={search}
                onSearch={setSearch}
                signedIn={signedIn}
                firstName={firstName}
                topic={topic}
                onTopic={setTopic}
                guest={guest}
                onGuest={(g) => {
                  setGuest(g)
                  setError(null)
                }}
                draft={draft}
                onDraft={(d) => {
                  setDraft(d)
                  if (error) setError(null)
                }}
                sending={sending}
                error={error}
                onSend={() => void send()}
              />
            )}
            {tab === "help" && (
              <HelpTab help={help} query={helpQuery} onQuery={setHelpQuery} view={helpView} onView={setHelpView} onStart={startNew} />
            )}
          </div>

          {!inThread && !inHelpDetail && (
            <nav aria-label="Help chat" className="grid grid-cols-3 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
              {(
                [
                  ["home", "Home", Home],
                  ["messages", "Messages", MessageCircle],
                  ["help", "Help", BookOpen],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => {
                    setTab(id)
                    setThread(null)
                    if (id === "help") setHelpView({ group: null, item: null })
                  }}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm font-bold outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
                    tab === id ? "text-accent" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-5" strokeWidth={tab === id ? 2.4 : 2} />
                  {label}
                  {id === "messages" && unread > 0 && (
                    <span className="absolute top-2 left-[calc(50%+0.5rem)] flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-tint-coral px-1 text-xs text-foreground">
                      {unread}
                      <span className="sr-only"> new</span>
                    </span>
                  )}
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
      <LauncherButton open={open} unread={unread} onClick={() => setOpen((v) => !v)} />
    </>
  )
}

/* ------------------------------------------------------------------ headers */

function CloseButton({ onClose, light }: { onClose: () => void; light?: boolean }) {
  return (
    <button type="button" aria-label="Close the help chat" onClick={onClose} className={cn(ICON_BUTTON, light && "text-white hover:bg-white/15")}>
      <X aria-hidden className="size-5" />
    </button>
  )
}

function HomeHeader({ titleId, name, onClose }: { titleId: string; name: string | null; onClose: () => void }) {
  return (
    <header className="shrink-0 bg-accent px-6 pt-4 pb-14 text-white">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-heading text-lg font-extrabold">
          <Mark tone="white" className="size-7" />
          Loving Keepers
        </span>
        <CloseButton light onClose={onClose} />
      </div>
      <h2 id={titleId} className="mt-4 font-heading text-3xl leading-tight font-extrabold">
        Hello{name ? ` ${name}` : ""} <span aria-hidden>👋</span>
        <span className="block text-white/80">How can we help?</span>
      </h2>
    </header>
  )
}

function PlainHeader({ titleId, title, onBack, onClose }: { titleId: string; title: string; onBack?: () => void; onClose: () => void }) {
  return (
    <header className="flex shrink-0 items-center gap-1 border-b border-line bg-surface px-2 py-2">
      {onBack ? (
        <button type="button" aria-label="Back" onClick={onBack} className={ICON_BUTTON}>
          <ArrowLeft aria-hidden className="size-5" />
        </button>
      ) : (
        <span className="size-10" />
      )}
      <h2 id={titleId} className="min-w-0 flex-1 truncate text-center text-lg font-bold">
        {title}
      </h2>
      <CloseButton onClose={onClose} />
    </header>
  )
}

function ThreadHeader({
  titleId,
  expanded,
  canSearch,
  onBack,
  onClose,
  onExpand,
  onSearch,
  onDownload,
}: {
  titleId: string
  expanded: boolean
  canSearch: boolean
  onBack: () => void
  onClose: () => void
  onExpand: () => void
  onSearch: () => void
  onDownload: () => void
}) {
  const item =
    "flex min-h-11 w-full cursor-default items-center gap-3 rounded-lg px-3 text-base outline-none select-none data-[highlighted]:bg-mist [&_svg]:size-4.5 [&_svg]:text-muted-foreground"
  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-2">
      <button type="button" aria-label="Back to messages" onClick={onBack} className={ICON_BUTTON}>
        <ArrowLeft aria-hidden className="size-5" />
      </button>
      <TeamAvatar className="size-10" />
      <div className="min-w-0 flex-1 leading-tight">
        <h2 id={titleId} className="truncate font-bold">
          Loving Keepers
        </h2>
        <p className="truncate text-sm text-muted-foreground">Our care team</p>
      </div>
      <Menu.Root>
        <Menu.Trigger aria-label="More options" className={ICON_BUTTON}>
          <Ellipsis aria-hidden className="size-5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner sideOffset={6} align="end" className="z-[90]">
            <Menu.Popup className="w-60 rounded-2xl bg-surface p-1.5 shadow-[0_10px_30px_rgb(31_38_41/0.16)] ring-1 ring-line outline-none">
              <Menu.Item onClick={onExpand} className={cn(item, "max-sm:hidden")}>
                {expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
                {expanded ? "Make smaller" : "Make bigger"}
              </Menu.Item>
              {canSearch && (
                <Menu.Item onClick={onSearch} className={item}>
                  <Search aria-hidden />
                  Search this conversation
                </Menu.Item>
              )}
              <Menu.Item onClick={onDownload} className={item}>
                <Download aria-hidden />
                Download a copy
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <CloseButton onClose={onClose} />
    </header>
  )
}

function TeamAvatar({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-accent", className)}>
      <Mark tone="white" className="size-[62%]" />
    </span>
  )
}

/* ------------------------------------------------------------------ home */

function HomeTab({
  recent,
  links,
  onStart,
  onOpen,
  onSearch,
}: {
  recent: VisitorConversation | null
  links: QuickLink[]
  onStart: () => void
  onOpen: (id: string) => void
  onSearch: (q: string) => void
}) {
  const [q, setQ] = useState("")
  const card = "rounded-2xl bg-surface shadow-[0_1px_2px_rgb(31_38_41/0.06),0_4px_14px_rgb(31_38_41/0.06)] ring-1 ring-line/60"
  return (
    <div className="relative z-10 -mt-9 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
      {recent && (
        <button type="button" onClick={() => onOpen(recent.id)} className={cn(card, "flex items-start gap-3 p-4 text-left outline-none hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring")}>
          <TeamAvatar className="size-10" />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-bold">Your last conversation</span>
              <span className="shrink-0 text-sm text-muted-foreground">{ago(recent.lastMessageAt)}</span>
            </span>
            <span className="mt-0.5 line-clamp-2 block text-muted-foreground">{recent.preview || "Open to see the messages"}</span>
          </span>
          {recent.unread > 0 && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent" aria-label="New reply" />}
        </button>
      )}

      <button
        type="button"
        onClick={onStart}
        className={cn(card, "group flex items-center gap-3 p-4 text-left outline-none hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring")}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Send us a message</span>
          <span className="block text-muted-foreground">We will reply here</span>
        </span>
        <Send aria-hidden className="size-5 text-accent transition-transform group-hover:translate-x-0.5" />
      </button>

      <div className={cn(card, "p-2")}>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            onSearch(q)
          }}
          className="relative"
        >
          <label htmlFor="lk-help-home" className="sr-only">
            Search for help
          </label>
          <input id="lk-help-home" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for help" className={cn(FIELD, "bg-mist pr-11 ring-0")} />
          <button type="submit" aria-label="Search" className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-accent">
            <Search aria-hidden className="size-5" />
          </button>
        </form>
        {links.length > 0 && (
          <ul className="mt-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 font-bold no-underline outline-none hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring"
                >
                  {l.label}
                  <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

    </div>
  )
}


/* ------------------------------------------------------------------ messages list */

function MessagesTab({
  conversations,
  loaded,
  onOpen,
  onStart,
}: {
  conversations: VisitorConversation[]
  loaded: boolean
  onOpen: (id: string) => void
  onStart: () => void
}) {
  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-surface">
      {conversations.length ? (
        <ul className="flex-1 divide-y divide-line overflow-y-auto">
          {conversations.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onOpen(c.id)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none hover:bg-mist focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring">
                <TeamAvatar className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate", c.unread ? "font-bold" : "font-semibold")}>{TOPIC_CHOICE[c.topic].replace(/^I'm |^I /, "")}</span>
                    <span className="shrink-0 text-sm text-muted-foreground">{ago(c.lastMessageAt)}</span>
                  </span>
                  <span className={cn("mt-0.5 line-clamp-2 block", c.unread ? "text-foreground" : "text-muted-foreground")}>
                    {c.lastSender === "visitor" ? "You: " : ""}
                    {c.preview}
                  </span>
                  {c.status === "closed" && <span className="mt-1 inline-block rounded-full bg-mist px-2 text-sm text-muted-foreground">Closed</span>}
                </span>
                {c.unread > 0 && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accent" aria-label="New reply" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
            <MessageCircle aria-hidden className="size-6" />
          </span>
          <p className="mt-4 text-lg font-bold">{loaded ? "No messages yet" : "Loading your messages"}</p>
          <p className="mt-1 text-muted-foreground">Questions about care, prices or working with us: we&apos;re here to help.</p>
        </div>
      )}
      <div className="border-t border-line p-4">
        <button
          type="button"
          onClick={onStart}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-lg font-bold text-white outline-none hover:bg-accent-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Send us a message
          <Send aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ thread */

function ThreadView({
  isNew,
  closed,
  messages,
  search,
  onSearch,
  signedIn,
  firstName,
  topic,
  onTopic,
  guest,
  onGuest,
  draft,
  onDraft,
  sending,
  error,
  onSend,
}: {
  isNew: boolean
  closed: boolean
  messages: VisitorMessage[]
  search: string | null
  onSearch: (s: string | null) => void
  signedIn: boolean
  firstName: string | null
  topic: Topic | null
  onTopic: (t: Topic | null) => void
  guest: { name: string; email: string }
  onGuest: (g: { name: string; email: string }) => void
  draft: string
  onDraft: (s: string) => void
  sending: boolean
  error: string | null
  onSend: () => void
}) {
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const shown = useMemo(() => {
    const q = search?.trim().toLowerCase()
    return q ? messages.filter((m) => m.body.toLowerCase().includes(q)) : messages
  }, [messages, search])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [shown.length, topic, isNew])

  useEffect(() => {
    if (!isNew || topic) inputRef.current?.focus()
  }, [isNew, topic])

  // The textarea grows with the message, up to about six lines.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [draft])

  const choosing = isNew && !topic
  const askGuest = isNew && !!topic && !signedIn

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {search !== null && (
        <div className="border-b border-line bg-surface px-3 py-2">
          <label htmlFor="lk-chat-search" className="sr-only">
            Search this conversation
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="lk-chat-search"
              autoFocus
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault()
                  onSearch(null)
                }
              }}
              placeholder="Search this conversation"
              className={cn(FIELD, "bg-mist pl-10 ring-0")}
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite" aria-relevant="additions">
        <p className="mx-auto mb-4 max-w-xs text-center text-sm text-muted-foreground">
          No question is too small. We will reply here.
        </p>

        {isNew && (
          <div className="flex flex-col gap-3">
            <TeamBubble>
              Hello{firstName ? ` ${firstName}` : ""} <span aria-hidden>👋</span> Thanks for getting in touch. So we can help you faster, which of these fits you best?
            </TeamBubble>
            {topic && (
              <>
                <VisitorBubble>{TOPIC_CHOICE[topic]}</VisitorBubble>
                <TeamBubble>
                  {signedIn
                    ? "Got it. Write your question below and a coordinator will reply here."
                    : "Got it. Tell us your name and your question, and add your email if you'd like the answer there too."}
                </TeamBubble>
              </>
            )}
          </div>
        )}

        <ol className="flex flex-col gap-1.5">
          {shown.map((m, i) => {
            const next = shown[i + 1]
            const lastOfRun = !next || next.sender !== m.sender
            return (
              <li key={m.id} className={cn(lastOfRun && "mb-2")}>
                {m.sender === "system" ? (
                  <p className="mx-auto my-2 max-w-[90%] rounded-2xl bg-tint-sky/55 px-4 py-2.5 text-center text-sm">{m.body}</p>
                ) : m.sender === "visitor" ? (
                  <VisitorBubble meta={lastOfRun ? ago(m.createdAt) : undefined}>{m.body}</VisitorBubble>
                ) : (
                  <TeamBubble meta={lastOfRun ? `${m.staffName ?? "Coordinator"} · Loving Keepers · ${ago(m.createdAt)}` : undefined}>{m.body}</TeamBubble>
                )}
              </li>
            )
          })}
        </ol>
        {search && !shown.length && <p className="text-center text-muted-foreground">Nothing in this conversation matches.</p>}
        {closed && !isNew && (
          <p className="mt-2 text-center text-sm text-muted-foreground">This conversation was closed. Send a message to open it again.</p>
        )}
        <div ref={endRef} />
      </div>

      {choosing ? (
        <div className="flex flex-col gap-2 border-t border-line bg-surface p-3">
          {TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTopic(t)}
              className="min-h-11 rounded-xl px-4 py-2.5 text-left font-semibold ring-1 ring-line outline-none hover:bg-mist hover:ring-foreground/30 focus-visible:outline-3 focus-visible:outline-ring"
            >
              {TOPIC_CHOICE[t]}
            </button>
          ))}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSend()
          }}
          className="border-t border-line bg-surface p-3"
        >
          {askGuest && (
            <div className="mb-2 grid grid-cols-2 gap-2">
              <label className="sr-only" htmlFor="lk-chat-name">
                Your name
              </label>
              <input
                id="lk-chat-name"
                autoComplete="name"
                maxLength={120}
                value={guest.name}
                onChange={(e) => onGuest({ ...guest, name: e.target.value })}
                placeholder="Your name"
                className={FIELD}
              />
              <label className="sr-only" htmlFor="lk-chat-email">
                Email, optional
              </label>
              <input
                id="lk-chat-email"
                type="email"
                autoComplete="email"
                maxLength={200}
                value={guest.email}
                onChange={(e) => onGuest({ ...guest, email: e.target.value })}
                placeholder="Email (optional)"
                className={FIELD}
              />
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl bg-mist p-1.5 pl-3.5 focus-within:ring-2 focus-within:ring-accent">
            <label htmlFor="lk-chat-message" className="sr-only">
              Your message
            </label>
            <textarea
              id="lk-chat-message"
              ref={inputRef}
              rows={1}
              maxLength={MAX_MESSAGE}
              value={draft}
              onChange={(e) => onDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  onSend()
                }
              }}
              placeholder={isNew ? "Write your question" : "Write a message"}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-base outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              aria-label="Send"
              aria-busy={sending || undefined}
              disabled={sending || !draft.trim()}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-white outline-none hover:bg-accent-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:bg-line disabled:text-muted-foreground"
            >
              <ArrowUp aria-hidden className={cn("size-5", sending && "motion-safe:animate-pulse")} strokeWidth={2.5} />
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-sm font-bold text-destructive">
              {error}
            </p>
          ) : (
            isNew && (
              <button type="button" onClick={() => onTopic(null)} className="mt-1.5 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
                Change what this is about
              </button>
            )
          )}
        </form>
      )}
    </div>
  )
}

function TeamBubble({ children, meta }: { children: React.ReactNode; meta?: string }) {
  return (
    <div className="flex max-w-[88%] flex-col items-start">
      <div className="rounded-2xl rounded-bl-md bg-surface px-4 py-2.5 whitespace-pre-wrap shadow-[0_1px_2px_rgb(31_38_41/0.06)] ring-1 ring-line [overflow-wrap:anywhere]">
        {children}
      </div>
      {meta && <p className="mt-1 text-sm text-muted-foreground">{meta}</p>}
    </div>
  )
}

function VisitorBubble({ children, meta }: { children: React.ReactNode; meta?: string }) {
  return (
    <div className="ml-auto flex max-w-[88%] flex-col items-end">
      <div className="rounded-2xl rounded-br-md bg-accent px-4 py-2.5 whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{children}</div>
      {meta && <p className="mt-1 text-sm text-muted-foreground">{meta}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ help */

function HelpTab({
  help,
  query,
  onQuery,
  view,
  onView,
  onStart,
}: {
  help: HelpGroup[]
  query: string
  onQuery: (q: string) => void
  view: HelpView
  onView: (v: HelpView) => void
  onStart: () => void
}) {
  const row =
    "flex w-full items-center gap-3 px-4 py-3.5 text-left outline-none hover:bg-mist focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"

  if (view.group !== null && view.item !== null) {
    const item = help[view.group]?.items[view.item]
    if (!item) return null
    return (
      <div className="flex-1 overflow-y-auto bg-surface px-5 py-5">
        <h3 className="text-xl leading-snug font-bold">{item.q}</h3>
        <div className="mt-3 text-muted-foreground [&_a]:font-bold [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-2">{item.a}</div>
        <div className="mt-8 rounded-2xl bg-mist p-4">
          <p className="font-bold">Still have a question?</p>
          <button type="button" onClick={onStart} className="mt-1 inline-flex min-h-11 items-center gap-2 font-bold text-accent underline underline-offset-4">
            Send us a message
            <Send aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    )
  }

  if (view.group !== null) {
    const group = help[view.group]
    return (
      <ul className="flex-1 divide-y divide-line overflow-y-auto bg-surface">
        {group?.items.map((it, i) => (
          <li key={it.q}>
            <button type="button" onClick={() => onView({ group: view.group, item: i })} className={row}>
              <span className="min-w-0 flex-1 font-semibold">{it.q}</span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    )
  }

  const q = query.trim().toLowerCase()
  const words = q.split(/\s+/).filter(Boolean)
  const results = q
    ? help.flatMap((g, gi) => g.items.map((it, ii) => ({ ...it, gi, ii, group: g.title }))).filter((it) => words.every((w) => `${it.q} ${it.group}`.toLowerCase().includes(w)))
    : []

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <div className="p-3">
        <label htmlFor="lk-help-search" className="sr-only">
          Search for help
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <input id="lk-help-search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search for help" className={cn(FIELD, "bg-mist pl-10 ring-0")} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {q ? (
          results.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {results.map((r) => (
                <li key={`${r.gi}-${r.ii}`}>
                  <button type="button" onClick={() => onView({ group: r.gi, item: r.ii })} className={row}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{r.q}</span>
                      <span className="block text-sm text-muted-foreground">{r.group}</span>
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-8 text-center">
              <p className="font-bold">No answers match &ldquo;{query.trim()}&rdquo;</p>
              <button type="button" onClick={onStart} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold text-accent underline underline-offset-4">
                Ask a coordinator instead
              </button>
            </div>
          )
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {help.map((g, gi) => (
              <li key={g.title}>
                <button type="button" onClick={() => onView({ group: gi, item: null })} className={row}>
                  <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", GROUP_TINT[gi % GROUP_TINT.length])}>
                    <GroupIcon title={g.title} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{g.title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {g.items.length} {g.items.length === 1 ? "answer" : "answers"}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

const GROUP_TINT = ["bg-tint-sky", "bg-tint-marigold", "bg-tint-lilac", "bg-tint-coral"]

function GroupIcon({ title }: { title: string }) {
  const t = title.toLowerCase()
  const Icon = t.includes("book") ? CalendarCheck : t.includes("price") ? Wallet : t.includes("safe") ? ShieldCheck : t.includes("caregiver") ? HeartHandshake : BookOpen
  return <Icon aria-hidden className="size-5" />
}

/* ------------------------------------------------------------------ helpers */

function ago(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < 60_000) return "Just now"
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso))
}
