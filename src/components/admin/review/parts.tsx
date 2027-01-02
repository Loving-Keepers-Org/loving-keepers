"use client"

import { useState, useTransition } from "react"
import { Check, Clock, X } from "lucide-react"
import { cn } from "cn"
import type { ActionResult } from "@/lib/validation/auth"

// Building blocks shared by the caregiver review panel and its interview and assessment sections.

export const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-base font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
export const primary = `${btn} bg-primary text-primary-foreground hover:bg-accent-hover`
export const outline = `${btn} bg-surface ring-1 ring-input hover:bg-mist`
export const quiet = `${btn} text-muted-foreground hover:bg-mist hover:text-foreground`

export type State = "done" | "failed" | "waiting" | "todo" | "missing"

export function Dot({ state }: { state: State }) {
  const label = { done: "Done", failed: "Failed or rejected", waiting: "Waiting on a result", todo: "To do", missing: "Not uploaded" }[state]
  return (
    <span className="shrink-0" title={label}>
      <span className="sr-only">{label}: </span>
      {state === "done" ? (
        <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-full bg-primary text-white"><Check className="size-4" /></span>
      ) : state === "failed" ? (
        <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-full bg-destructive text-white"><X className="size-4" /></span>
      ) : state === "waiting" ? (
        <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-full bg-amber-100 text-amber-800"><Clock className="size-4" /></span>
      ) : (
        <span aria-hidden className={cn("inline-flex size-7 rounded-full border-2", state === "missing" ? "border-dashed border-input" : "border-input")} />
      )}
    </span>
  )
}

/** A short text box that appears under a line, for a reason or a note. */
export function NoteBox({ label, required, busy, confirm, onConfirm, onCancel }: { label: string; required?: boolean; busy: boolean; confirm: string; onConfirm: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("")
  return (
    <form
      className="mt-3 flex flex-col gap-2 rounded-lg bg-mist p-3 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault()
        if (!required || text.trim()) onConfirm(text.trim())
      }}
    >
      <label className="sr-only" htmlFor={`note-${label}`}>{label}</label>
      <input id={`note-${label}`} autoFocus value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={label} className="min-h-10 min-w-0 flex-1 rounded-lg border border-input bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-ring" />
      <div className="flex gap-2">
        <button type="submit" className={primary} disabled={busy || (required && !text.trim())}>{confirm}</button>
        <button type="button" className={quiet} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

export function Line({ state, title, sub, actions, children }: { state: State; title: string; sub?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="border-b border-line py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Dot state={state} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{title}</p>
          {sub && <p className="text-base text-muted-foreground">{sub}</p>}
        </div>
        {actions && <div className="flex w-full flex-wrap gap-2 pl-11 sm:w-auto sm:pl-0">{actions}</div>}
      </div>
      {children && <div className="pl-11">{children}</div>}
    </li>
  )
}

export function useRun() {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<ActionResult>, after?: () => void) => {
    setError(null)
    start(async () => {
      const res = await fn()
      if (!res.ok) setError(res.message ?? Object.values(res.fieldErrors ?? {})[0] ?? "That did not save. Try again.")
      else after?.()
    })
  }
  return { pending, error, run }
}

