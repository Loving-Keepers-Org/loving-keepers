"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { markChatRead, replyToChat, setChatOwner, setChatStatus } from "@/app/admin/inbox/actions"
import { MAX_MESSAGE } from "@/lib/support/shared"

/** Reloads the page's data every so often while the tab is visible, so new messages show up. */
export function AutoRefresh({ seconds = 15, markRead }: { seconds?: number; markRead?: string }) {
  const router = useRouter()
  useEffect(() => {
    if (markRead) void markChatRead(markRead)
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return
      if (markRead) void markChatRead(markRead)
      router.refresh()
    }, seconds * 1000)
    return () => clearInterval(timer)
  }, [router, seconds, markRead])
  return null
}

/** Keeps the newest message in view when the conversation loads or grows. */
export function ScrollToEnd({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "end" })
  }, [count])
  return <div ref={ref} />
}

export function ChatReplyForm({ id, closed }: { id: string; closed: boolean }) {
  const [body, setBody] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function send(close: boolean) {
    start(async () => {
      setError(null)
      const res = await replyToChat(id, { body, close })
      if (res.ok) setBody("")
      else setError(res.fieldErrors?.body ?? res.message ?? "That did not send.")
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send(false)
      }}
      className="flex flex-col gap-3"
    >
      <div className="float-field" data-float="auto">
      <label htmlFor="reply" className="float-label">
        Your reply
      </label>
      <Textarea
        id="reply"
        rows={4}
        maxLength={MAX_MESSAGE}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            send(false)
          }
        }}
        aria-describedby="reply-hint"
        aria-invalid={!!error || undefined}
        placeholder={closed ? "Replying opens the conversation again" : "Write to them as you would on the phone"}
      />
      </div>
      <p id="reply-hint" className="text-base text-muted-foreground">
        They see your first name. They are emailed your reply if they have left the chat. Ctrl or ⌘ + Enter sends.
      </p>
      {error && (
        <p role="alert" className="font-bold text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending} disabled={!body.trim()}>
          Send reply
        </Button>
        {!closed && (
          <Button type="button" variant="outline" disabled={pending || !body.trim()} onClick={() => send(true)}>
            Send and close
          </Button>
        )}
      </div>
    </form>
  )
}

export function ChatStatusButton({ id, closed }: { id: string; closed: boolean }) {
  const [pending, start] = useTransition()
  return (
    <Button type="button" variant="outline" loading={pending} onClick={() => start(async () => void (await setChatStatus(id, closed ? "open" : "closed")))}>
      {closed ? "Open again" : "Close conversation"}
    </Button>
  )
}

export function ChatOwnerSelect({ id, ownerId, staff }: { id: string; ownerId: string | null; staff: { id: string; name: string }[] }) {
  const [pending, start] = useTransition()
  return (
    <div className="float-field" data-float="auto">
      <label htmlFor="owner" className="float-label">
        Owner
      </label>
      <Select
        id="owner"
        defaultValue={ownerId ?? ""}
        disabled={pending}
        aria-busy={pending || undefined}
        onChange={(e) => {
          const v = e.target.value || null
          start(async () => void (await setChatOwner(id, v)))
        }}
      >
        <option value="">No owner</option>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
    </div>
  )
}
