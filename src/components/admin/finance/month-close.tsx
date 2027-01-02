"use client"

import { useState, useTransition } from "react"
import { Lock, LockOpen } from "lucide-react"
import { closeMonth, reopenMonth } from "@/app/admin/finance/actions"

/** Close a finished month (its figures are kept as they stand), or reopen a closed one with a reason. */
export function MonthClose({ month, label, closed, finished }: { month: string; label: string; closed: { at: string; note: string } | null; finished: boolean }) {
  const [text, setText] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const run = () =>
    start(async () => {
      setMsg(null)
      const r = closed ? await reopenMonth({ month, reason: text }) : await closeMonth({ month, note: text })
      if (!r.ok) setMsg(r.message ?? "That didn't work. Try again.")
      else setText("")
    })
  return (
    <section aria-labelledby="close-h" className="rounded-2xl bg-card p-5 ring-1 ring-line">
      <h2 id="close-h" className="flex items-center gap-2 text-xl">
        {closed ? <Lock aria-hidden className="size-5 text-accent" /> : <LockOpen aria-hidden className="size-5 text-muted-foreground" />}
        {closed ? `${label} is closed` : `Close ${label}`}
      </h2>
      {closed ? (
        <p className="mt-2 text-muted-foreground">Closed {closed.at}. Entries dated in it can&apos;t be added, changed or voided.{closed.note ? ` Note: ${closed.note}` : ""}</p>
      ) : finished ? (
        <p className="mt-2 text-muted-foreground">When the month is checked against Paystack and the bank, close it. Its figures are saved as they stand, and its entries are locked.</p>
      ) : (
        <p className="mt-2 text-muted-foreground">You can close {label} once it has ended.</p>
      )}
      {(closed || finished) && (
        <div className="mt-3 flex flex-col gap-2">
          <label htmlFor="close-text" className="font-bold">{closed ? "Why reopen it?" : "Note (optional)"}</label>
          <input id="close-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={closed ? 300 : 500} placeholder={closed ? "For example: a late receipt for 14 December" : "For example: checked against the bank statement"} className="min-h-11 rounded-lg border border-line bg-surface px-3" />
          {msg && <p role="alert" className="font-bold text-destructive">{msg}</p>}
          <button type="button" onClick={run} disabled={pending || (!!closed && text.trim().length < 5)} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-foreground px-4 font-bold text-white disabled:opacity-50">
            {pending ? "Working…" : closed ? "Reopen the month" : `Close ${label}`}
          </button>
        </div>
      )}
    </section>
  )
}
