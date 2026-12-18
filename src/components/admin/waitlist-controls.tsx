"use client"

import { useState, useTransition } from "react"
import { updateWaitlistEntry } from "@/app/admin/waitlist/actions"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { WAITLIST_STATUS, type WaitlistStatus } from "@/lib/admin/waitlist"

/** Status and private note for one person on the waitlist. */
export function WaitlistEntryForm({ id, status, staffNote }: { id: string; status: WaitlistStatus; staffNote: string | null }) {
  const [s, setS] = useState<WaitlistStatus>(status)
  const [note, setNote] = useState(staffNote ?? "")
  const [msg, setMsg] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [pending, start] = useTransition()
  const changed = s !== status || note.trim() !== (staffNote ?? "")

  return (
    <form
      className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[12rem_1fr_auto] sm:items-start"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await updateWaitlistEntry({ id, status: s, staffNote: note })
          setMsg(res.ok ? { tone: "info", text: "Saved." } : { tone: "error", text: res.message ?? "That did not save." })
        })
      }}
    >
      <label className="sr-only" htmlFor={`status-${id}`}>
        Status
      </label>
      <Select id={`status-${id}`} value={s} onChange={(e) => setS(e.target.value as WaitlistStatus)}>
        {Object.entries(WAITLIST_STATUS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <label className="sr-only" htmlFor={`note-${id}`}>
        Staff note
      </label>
      <Textarea id={`note-${id}`} rows={1} maxLength={2000} placeholder="Note for the team (not shown to them)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" variant="outline" loading={pending} disabled={!changed}>
        Save
      </Button>
      {msg && (
        <p role={msg.tone === "error" ? "alert" : "status"} className={`sm:col-span-3 ${msg.tone === "error" ? "font-bold text-destructive" : "text-muted-foreground"}`}>
          {msg.text}
        </p>
      )}
    </form>
  )
}
