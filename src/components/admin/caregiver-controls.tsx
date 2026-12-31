"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DatePicker } from "@/components/ui/pickers"
import { Select } from "@/components/ui/select"
import { Field, FormMessage } from "@/components/ui/field"
import {
  decideService,
  moveStage,
  recordCheck,
  reviewDocument,
  setReferenceCalled,
  staffFileLink,
} from "@/app/admin/caregivers/actions"
import { CHECK_TYPES, isForward, MOVE_LABEL, MOVES, needsReason, type Stage } from "@/lib/admin/pipeline"
import type { ActionResult } from "@/lib/validation/auth"

const textareaClass =
  "min-h-20 w-full rounded-md border border-input bg-surface px-3 py-2 text-base text-foreground hover:border-foreground focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive"

/** Runs a server action, keeps its result for display and reports whether it worked. */
function useAction() {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)
  function run(action: () => Promise<ActionResult>, onDone?: () => void) {
    setResult(null)
    start(async () => {
      const res = await action()
      setResult(res)
      if (res.ok) onDone?.()
    })
  }
  return { pending, result, run }
}

function Problem({ result }: { result: ActionResult | null }) {
  if (!result || result.ok || !result.message) return null
  return <FormMessage tone="error">{result.message}</FormMessage>
}

/** The stage buttons. Rejecting or suspending opens a reason box first. */
export function StageMover({ caregiverId, from }: { caregiverId: string; from: Stage }) {
  const { pending, result, run } = useAction()
  const [choice, setChoice] = useState<Stage | null>(null)
  const [note, setNote] = useState("")
  const moves = MOVES[from]
  if (moves.length === 0) return <p className="text-muted-foreground">Rejected applications are closed.</p>

  const submit = (to: Stage, text: string) =>
    run(() => moveStage({ caregiverId, to, note: text }), () => {
      setChoice(null)
      setNote("")
    })

  return (
    <div className="flex flex-col gap-4">
      <Problem result={result} />
      <div className="flex flex-wrap gap-3">
        {moves.map((to) => (
          <Button
            key={to}
            type="button"
            variant={isForward(from, to) ? "default" : "outline"}
            loading={pending && choice === to}
            disabled={pending}
            aria-expanded={needsReason(to) || !isForward(from, to) ? choice === to : undefined}
            onClick={() => {
              if (isForward(from, to)) {
                setChoice(to)
                submit(to, "")
              } else setChoice(choice === to ? null : to)
            }}
          >
            {MOVE_LABEL[to]}
          </Button>
        ))}
      </div>
      {choice && !isForward(from, choice) && (
        <form
          className="flex flex-col gap-3 rounded-md bg-mist p-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit(choice, note)
          }}
        >
          <Field
            id="stageNote"
            label={needsReason(choice) ? "Reason (required)" : "Note (optional)"}
            hint="Kept in the caregiver's history. Staff can see it; the caregiver cannot."
            error={result?.fieldErrors?.note}
          >
            {(a) => <textarea {...a} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={pending}>
              {MOVE_LABEL[choice]}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setChoice(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

/** Opens a private file through a fresh 10-minute link. */
export function OpenFile({
  bucket,
  path,
  label,
}: {
  bucket: "caregiver-documents" | "caregiver-photos"
  path: string
  label: string
}) {
  const [pending, start] = useTransition()
  const [failed, setFailed] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="link"
        loading={pending}
        onClick={() =>
          start(async () => {
            setFailed(false)
            const { url } = await staffFileLink({ bucket, path })
            if (url) window.open(url, "_blank", "noopener,noreferrer")
            else setFailed(true)
          })
        }
      >
        {label}
      </Button>
      {failed && <span className="text-base font-bold text-destructive">The file could not be opened.</span>}
    </>
  )
}

export function DocumentReview({
  caregiverId,
  documentId,
  status,
  reviewNote,
  expiresOn,
}: {
  caregiverId: string
  documentId: string
  status: string
  reviewNote: string
  expiresOn: string | null
}) {
  const { pending, result, run } = useAction()
  const [note, setNote] = useState(reviewNote)
  const [expires, setExpires] = useState(expiresOn ?? "")
  const decide = (next: "verified" | "rejected" | "uploaded") =>
    run(() => reviewDocument({ caregiverId, documentId, status: next, note: note.trim(), expiresOn: expires }))

  return (
    <div className="flex flex-col gap-3">
      <Problem result={result} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`note-${documentId}`} label="Review note" error={result?.fieldErrors?.note}>
          {(a) => <Input {...a} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <Field id={`expires-${documentId}`} label="Expires on (if it has a date)">
          {(a) => <DatePicker {...a} value={expires} onChange={setExpires} min={new Date().toISOString().slice(0, 10)} max={`${new Date().getUTCFullYear() + 15}-12-31`} placeholder="No expiry date" />}
        </Field>
      </div>
      <div className="flex flex-wrap gap-3">
        {status !== "verified" && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => decide("verified")}>
            Mark verified
          </Button>
        )}
        {status !== "rejected" && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => decide("rejected")}>
            Reject document
          </Button>
        )}
        {status !== "uploaded" && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => decide("uploaded")}>
            Undo decision
          </Button>
        )}
      </div>
    </div>
  )
}

export function ServiceDecision({
  caregiverId,
  serviceId,
  status,
  notes,
}: {
  caregiverId: string
  serviceId: string
  status: string
  notes: string
}) {
  const { pending, result, run } = useAction()
  const [note, setNote] = useState(notes)
  const decide = (next: "approved" | "rejected" | "pending") =>
    run(() => decideService({ caregiverId, serviceId, status: next, note: note.trim() }))
  return (
    <div className="flex flex-col gap-3">
      <Problem result={result} />
      <Field id={`svc-${serviceId}`} label="Note on this service">
        {(a) => <Input {...a} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-3">
        {status !== "approved" && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => decide("approved")}>
            Approve service
          </Button>
        )}
        {status !== "rejected" && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => decide("rejected")}>
            Not approved
          </Button>
        )}
        {status !== "pending" && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => decide("pending")}>
            Back to pending
          </Button>
        )}
      </div>
    </div>
  )
}

export function ReferenceCall({ caregiverId, referenceId, called }: { caregiverId: string; referenceId: string; called: boolean }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-col gap-3">
      <Problem result={result} />
      <Button
        type="button"
        variant={called ? "ghost" : "outline"}
        className="self-start"
        loading={pending}
        onClick={() => run(() => setReferenceCalled({ caregiverId, referenceId, called: !called }))}
      >
        {called ? "Undo: not called" : "Mark as called"}
      </Button>
    </div>
  )
}

export function CheckForm({ caregiverId }: { caregiverId: string }) {
  const { pending, result, run } = useAction()
  const [checkType, setCheckType] = useState<string>("")
  const [outcome, setOutcome] = useState<string>("")
  const [providerRef, setProviderRef] = useState("")
  const [notes, setNotes] = useState("")
  const [saved, setSaved] = useState(false)

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setSaved(false)
        run(
          () => recordCheck({ caregiverId, checkType, result: outcome, providerRef: providerRef.trim(), notes: notes.trim() }),
          () => {
            setSaved(true)
            setCheckType("")
            setOutcome("")
            setProviderRef("")
            setNotes("")
          },
        )
      }}
    >
      <Problem result={result} />
      {saved && <FormMessage tone="info">Check recorded.</FormMessage>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="checkType" label="Check">
          {(a) => (
            <Select {...a} value={checkType} onChange={(e) => setCheckType(e.target.value)}>
              <option value="">Choose a check</option>
              {CHECK_TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="checkResult" label="Result">
          {(a) => (
            <Select {...a} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="">Choose a result</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
              <option value="pending">Started, waiting on result</option>
            </Select>
          )}
        </Field>
      </div>
      <Field
        id="providerRef"
        label="Provider reference (optional)"
        hint="The verification provider's reference for this check. Never type a full ID or NIN number here."
      >
        {(a) => <Input {...a} value={providerRef} onChange={(e) => setProviderRef(e.target.value)} />}
      </Field>
      <Field id="checkNotes" label="Notes">
        {(a) => <textarea {...a} className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} />}
      </Field>
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Record check
      </Button>
    </form>
  )
}
