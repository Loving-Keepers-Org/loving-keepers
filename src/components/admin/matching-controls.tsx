"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"
import {
  addToShortlist,
  confirmAvailability,
  markNoMatch,
  removeFromShortlist,
  reviewRequest,
  sendShortlist,
} from "@/app/admin/requests/actions"
import type { ActionResult } from "@/lib/validation/auth"

type Reason = { key: string; text: string; points: number }

export type Candidate = {
  caregiverId: string
  name: string
  phone: string | null
  homeArea: string | null
  score: number
  reasons: Reason[]
  onShortlist: boolean
}

export type ShortlistRow = {
  id: string
  name: string
  phone: string | null
  score: number
  confirmed: boolean
  sent: boolean
  chosen: boolean
}

function useRun() {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult(null)
      setResult(await fn())
    })
  return { pending, result, run }
}

function Outcome({ result }: { result: ActionResult | null }) {
  if (!result?.message) return null
  return <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>
}

export function CandidateList({ requestId, candidates, open }: { requestId: string; candidates: Candidate[]; open: boolean }) {
  const { pending, result, run } = useRun()
  if (candidates.length === 0) {
    return (
      <p className="text-muted-foreground">
        Nobody passes every filter: approved for this service and age group, within their travel radius, free for every
        visit (with the travel buffer), no day off, not blocked by this family.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Outcome result={result} />
      <ol className="flex flex-col gap-3">
        {candidates.map((c, i) => (
          <li key={c.caregiverId} className="rounded-md bg-mist p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">
                {i + 1}. {c.name}
                {c.homeArea && <span className="font-normal text-muted-foreground"> · lives in {c.homeArea}</span>}
              </p>
              <p className="tabular-nums">
                <span className="font-bold">{c.score}</span> / 100
              </p>
            </div>
            <ul className="mt-2 flex flex-col gap-0.5 text-base">
              {c.reasons.map((r) => (
                <li key={r.key} className="flex justify-between gap-4">
                  <span>{r.text}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">+{r.points}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-x-5">
              {c.phone && (
                <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Call {c.phone}
                </a>
              )}
              {c.onShortlist ? (
                <span className="text-muted-foreground">On the shortlist</span>
              ) : (
                open && (
                  <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => addToShortlist(requestId, c.caregiverId))}>
                    Add to shortlist
                  </Button>
                )
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function ShortlistTable({
  requestId,
  rows,
  open,
  maxSend,
  blockedByReview,
}: {
  requestId: string
  rows: ShortlistRow[]
  open: boolean
  maxSend: number
  blockedByReview: boolean
}) {
  const { pending, result, run } = useRun()
  const [picked, setPicked] = useState<string[]>([])
  const sentCount = rows.filter((r) => r.sent).length
  const room = Math.max(0, maxSend - sentCount)
  const sendable = rows.filter((r) => r.confirmed && !r.sent)

  if (rows.length === 0) return <p className="text-muted-foreground">Nobody yet. Add caregivers from the ranked list below.</p>

  return (
    <div className="flex flex-col gap-4">
      <Outcome result={result} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left text-base">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-3">Caregiver</th>
              <th scope="col" className="py-2 pr-3">Score</th>
              <th scope="col" className="py-2 pr-3">Status</th>
              <th scope="col" className="py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line align-top">
                <td className="py-2 pr-3">
                  <span className="font-bold">{r.name}</span>
                  {r.phone && (
                    <a href={`tel:${r.phone}`} className="block underline underline-offset-4">
                      {r.phone}
                    </a>
                  )}
                </td>
                <td className="py-2 pr-3 tabular-nums">{r.score}</td>
                <td className="py-2 pr-3">
                  {r.chosen ? "Chosen by the family" : r.sent ? "Sent to the family" : r.confirmed ? "Confirmed free" : "Not rung yet"}
                </td>
                <td className="py-2">
                  {open && !r.sent && (
                    <div className="flex flex-wrap gap-x-4">
                      <Button
                        type="button"
                        variant="link"
                        disabled={pending}
                        onClick={() => run(() => confirmAvailability(requestId, r.id, !r.confirmed))}
                      >
                        {r.confirmed ? "Undo confirmed" : "Mark confirmed free"}
                      </Button>
                      <Button type="button" variant="link" disabled={pending} onClick={() => run(() => removeFromShortlist(requestId, r.id))}>
                        Remove
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <fieldset className="flex flex-col gap-2">
          <legend className="font-bold">Send to the customer</legend>
          {blockedByReview ? (
            <p>This is a sensitive request. Record your review above before sending any profile.</p>
          ) : sendable.length === 0 ? (
            <p className="text-muted-foreground">Ring caregivers and mark who is free; then you can send them.</p>
          ) : (
            <>
              <p className="text-base text-muted-foreground">
                {sentCount} sent so far; you can send {room} more (at most {maxSend} per request).
              </p>
              {sendable.map((r) => (
                <CheckboxRow
                  key={r.id}
                  label={r.name}
                  checked={picked.includes(r.id)}
                  disabled={!picked.includes(r.id) && picked.length >= room}
                  onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, r.id] : cur.filter((x) => x !== r.id)))}
                />
              ))}
              <Button
                type="button"
                className="self-start"
                loading={pending}
                disabled={picked.length === 0}
                onClick={() =>
                  run(async () => {
                    const res = await sendShortlist(requestId, picked)
                    if (res.ok) setPicked([])
                    return res
                  })
                }
              >
                Send {picked.length || ""} {picked.length === 1 ? "profile" : "profiles"} to the family
              </Button>
            </>
          )}
        </fieldset>
      )}
    </div>
  )
}

export function ReviewForm({ requestId }: { requestId: string }) {
  const form = useForm<{ note: string }>({ defaultValues: { note: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => reviewRequest(requestId, v))
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field
        id="note"
        label="What you checked"
        hint="For example: rang the family, read the passport, the caregivers on the shortlist have the right experience."
        error={form.formState.errors.note?.message}
      >
        {(a) => <Textarea {...a} rows={3} {...form.register("note")} />}
      </Field>
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Record review
      </Button>
    </form>
  )
}

export function NoMatchForm({ requestId }: { requestId: string }) {
  const [openForm, setOpenForm] = useState(false)
  const form = useForm<{ reason: string }>({ defaultValues: { reason: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => markNoMatch(requestId, v))
  if (!openForm)
    return (
      <Button type="button" variant="outline" onClick={() => setOpenForm(true)}>
        No suitable caregiver
      </Button>
    )
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field
        id="reason"
        label="Tell the family why"
        hint="They see this. Suggest another time if that would help."
        error={form.formState.errors.reason?.message}
      >
        {(a) => <Textarea {...a} rows={3} {...form.register("reason")} />}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="outline" loading={pending}>
          Close with no match
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpenForm(false)}>
          Keep looking
        </Button>
      </div>
    </form>
  )
}
