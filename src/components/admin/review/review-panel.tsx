"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Check, Clock, Eye, Lock, Phone, X } from "lucide-react"
import { cn } from "cn"
import { OpenFile } from "@/components/admin/caregiver-controls"
import { approveCaregiver, decideService, moveStage, recordCheck, reviewDocument, setReferenceCalled } from "@/app/admin/caregivers/actions"
import type { Stage } from "@/lib/admin/pipeline"
import type { ActionResult } from "@/lib/validation/auth"

// The right-hand side of the caregiver review screen: every checklist item on its own line with
// one-click decisions, and a single Approve that unlocks when everything is done.

export type DocItem = {
  key: string
  label: string
  required: boolean
  done: boolean
  doc: { id: string; path: string; status: "uploaded" | "verified" | "rejected" | "expired"; note: string; expiresOn: string | null; uploaded: string } | null
}
export type CheckItem = {
  type: "id" | "address" | "reference" | "interview" | "practical"
  label: string
  done: boolean
  latest: { result: "pending" | "passed" | "failed"; notes: string; when: string; by: string | null } | null
}
export type RefItem = { id: string; name: string; relationship: string; phone: string; called: string | null }
export type ServiceItem = { id: string; name: string; status: "pending" | "approved" | "rejected" }

export type ReviewData = {
  caregiverId: string
  stage: Stage
  submitted: boolean
  docs: DocItem[]
  checks: CheckItem[]
  refs: RefItem[]
  services: ServiceItem[]
  next: { id: string; name: string } | null
}

const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-base font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
const primary = `${btn} bg-primary text-primary-foreground hover:bg-accent-hover`
const outline = `${btn} bg-surface ring-1 ring-input hover:bg-mist`
const quiet = `${btn} text-muted-foreground hover:bg-mist hover:text-foreground`

type State = "done" | "failed" | "waiting" | "todo" | "missing"

function Dot({ state }: { state: State }) {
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
function NoteBox({ label, required, busy, confirm, onConfirm, onCancel }: { label: string; required?: boolean; busy: boolean; confirm: string; onConfirm: (text: string) => void; onCancel: () => void }) {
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

function Line({ state, title, sub, actions, children }: { state: State; title: string; sub?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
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

function useRun() {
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

const DOC_SUB = { uploaded: "Waiting for review", verified: "Verified", rejected: "Rejected", expired: "Expired" } as const

function DocLine({ item, caregiverId }: { item: DocItem; caregiverId: string }) {
  const { pending, error, run } = useRun()
  const [rejecting, setRejecting] = useState(false)
  const d = item.doc
  if (!d) return <Line state="missing" title={item.label} sub={item.required ? "Not uploaded yet" : "Optional · not uploaded"} />
  const state: State = d.status === "verified" ? "done" : d.status === "uploaded" ? "todo" : "failed"
  const decide = (status: "verified" | "rejected" | "uploaded", note = d.note) => run(() => reviewDocument({ caregiverId, documentId: d.id, status, note, expiresOn: d.expiresOn ?? "" }), () => setRejecting(false))
  return (
    <Line
      state={state}
      title={item.label + (item.required ? "" : " (optional)")}
      sub={
        <>
          {DOC_SUB[d.status]} · uploaded {d.uploaded}
          {d.expiresOn && ` · expires ${d.expiresOn}`}
          {d.note && d.status === "rejected" && ` · ${d.note}`}
        </>
      }
      actions={
        <>
          <OpenFile bucket="caregiver-documents" path={d.path} title={item.label} className={outline} label={<><Eye aria-hidden className="size-4" /> View</>} />
          {d.status === "uploaded" ? (
            <>
              <button type="button" className={primary} disabled={pending} onClick={() => decide("verified", "")}><Check aria-hidden className="size-4" /> Verified</button>
              <button type="button" className={outline} disabled={pending} aria-expanded={rejecting} onClick={() => setRejecting((v) => !v)}>Reject</button>
            </>
          ) : (
            <button type="button" className={quiet} disabled={pending} onClick={() => decide("uploaded", "")}>Undo</button>
          )}
        </>
      }
    >
      {rejecting && <NoteBox label="Why? The caregiver sees this" required busy={pending} confirm="Reject document" onConfirm={(t) => decide("rejected", t)} onCancel={() => setRejecting(false)} />}
      {error && <p role="alert" className="mt-2 font-bold text-destructive">{error}</p>}
    </Line>
  )
}

function CheckLine({ item, caregiverId, refs }: { item: CheckItem; caregiverId: string; refs?: RefItem[] }) {
  const { pending, error, run } = useRun()
  const [failing, setFailing] = useState(false)
  const l = item.latest
  const reopened = l?.result === "pending" && l.notes === "Reopened"
  const state: State = !l || reopened ? "todo" : l.result === "passed" ? "done" : l.result === "failed" ? "failed" : "waiting"
  const record = (result: "passed" | "failed" | "pending", notes = "") => run(() => recordCheck({ caregiverId, checkType: item.type, result, providerRef: "", notes }), () => setFailing(false))
  const sub = !l || reopened ? (item.type === "reference" && refs ? `${refs.length} referee${refs.length === 1 ? "" : "s"} · ${refs.filter((r) => r.called).length} called` : "Not done yet") : `${l.result === "passed" ? "Passed" : l.result === "failed" ? "Failed" : "Started, waiting on result"} · ${l.when}${l.by ? ` by ${l.by}` : ""}${l.notes && l.result === "failed" ? ` · ${l.notes}` : ""}`
  return (
    <Line
      state={state}
      title={item.label}
      sub={sub}
      actions={
        state === "done" ? (
          <button type="button" className={quiet} disabled={pending} onClick={() => record("pending", "Reopened")}>Undo</button>
        ) : (
          <>
            {(item.type === "id" || item.type === "address") && state !== "waiting" && (
              <button type="button" className={quiet} disabled={pending} onClick={() => record("pending")}>Started</button>
            )}
            <button type="button" className={primary} disabled={pending} onClick={() => record("passed")}><Check aria-hidden className="size-4" /> Passed</button>
            <button type="button" className={outline} disabled={pending} aria-expanded={failing} onClick={() => setFailing((v) => !v)}>Failed</button>
          </>
        )
      }
    >
      {refs && refs.length > 0 && <RefList refs={refs} caregiverId={caregiverId} />}
      {failing && <NoteBox label="What happened? Staff only" busy={pending} confirm="Record as failed" onConfirm={(t) => record("failed", t)} onCancel={() => setFailing(false)} />}
      {error && <p role="alert" className="mt-2 font-bold text-destructive">{error}</p>}
    </Line>
  )
}

function RefList({ refs, caregiverId }: { refs: RefItem[]; caregiverId: string }) {
  const { pending, run } = useRun()
  return (
    <ul className="mt-2 flex flex-col gap-1.5">
      {refs.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-mist/70 px-3 py-2">
          <span className="font-bold">{r.name}</span>
          <span className="text-muted-foreground">{r.relationship}</span>
          <a href={`tel:${r.phone}`} className="inline-flex min-h-9 items-center gap-1.5 font-bold underline underline-offset-4"><Phone aria-hidden className="size-4" /> {r.phone}</a>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setReferenceCalled({ caregiverId, referenceId: r.id, called: !r.called }))}
            className={cn("ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-bold", r.called ? "bg-primary/10 text-primary" : "ring-1 ring-input hover:bg-surface")}
          >
            {r.called ? <><Check aria-hidden className="size-4" /> Called</> : "Mark called"}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-5 first:mt-0">
      <h3 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="mt-1">{children}</ul>
    </section>
  )
}

export function ReviewPanel({ data }: { data: ReviewData }) {
  const router = useRouter()
  const { caregiverId, stage } = data
  const waiting = data.submitted && (stage === "applied" || stage === "checks" || stage === "interview")
  const [ticked, setTicked] = useState<string[]>(() => data.services.filter((s) => (waiting ? s.status !== "rejected" : s.status === "approved")).map((s) => s.id))
  const [closing, setClosing] = useState<null | "rejected" | "suspended">(null)
  const { pending, error, run } = useRun()
  const svc = useRun()

  const items = [...data.docs.filter((d) => d.required).map((d) => ({ label: d.label, done: d.done })), ...data.checks.map((c) => ({ label: c.label, done: c.done }))]
  const left = items.filter((i) => !i.done)
  const canApprove = left.length === 0 && ticked.length > 0
  const goNext = () => router.push(data.next ? `/admin/caregivers/${data.next.id}` : "/admin/caregivers")

  function toggle(s: ServiceItem) {
    const on = !ticked.includes(s.id)
    setTicked((t) => (on ? [...t, s.id] : t.filter((x) => x !== s.id)))
    // Approved caregivers: a service change applies straight away.
    if (!waiting && stage === "approved") svc.run(() => decideService({ caregiverId, serviceId: s.id, status: on ? "approved" : "rejected", note: "" }))
  }

  const byType = Object.fromEntries(data.checks.map((c) => [c.type, c]))

  return (
    <div className="flex flex-col">
      {!data.submitted ? (
        <p className="rounded-xl bg-mist p-4 text-muted-foreground">This application hasn&apos;t been sent yet, so there&apos;s nothing to review. You can look at what they&apos;ve filled in under Application.</p>
      ) : (
        <>
          <Group title="Documents">
            {data.docs.map((d) => <DocLine key={d.key + (d.doc?.id ?? "")} item={d} caregiverId={caregiverId} />)}
          </Group>
          <Group title="Checks">
            {byType.id && <CheckLine item={byType.id} caregiverId={caregiverId} />}
            {byType.address && <CheckLine item={byType.address} caregiverId={caregiverId} />}
            {byType.reference && <CheckLine item={byType.reference} caregiverId={caregiverId} refs={data.refs} />}
          </Group>
          <Group title="Interview">
            {byType.interview && <CheckLine item={byType.interview} caregiverId={caregiverId} />}
            {byType.practical && <CheckLine item={byType.practical} caregiverId={caregiverId} />}
          </Group>
          <Group title={waiting ? "Services to approve" : "Approved services"}>
            {!data.services.length ? (
              <li className="py-3 text-muted-foreground">No services chosen.</li>
            ) : (
              data.services.map((s) => {
                const on = ticked.includes(s.id)
                return (
                  <li key={s.id}>
                    <label className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-1 hover:bg-mist/60", stage === "rejected" && "pointer-events-none opacity-60")}>
                      <input type="checkbox" className="peer sr-only" checked={on} disabled={svc.pending || stage === "rejected"} onChange={() => toggle(s)} />
                      <span aria-hidden className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-md peer-focus-visible:outline-3 peer-focus-visible:outline-ring", on ? "bg-primary text-white" : "border-2 border-input bg-surface")}>{on && <Check className="size-4" />}</span>
                      <span className="flex-1">{s.name}</span>
                      {!waiting && s.status === "rejected" && <span className="text-sm text-muted-foreground">Not approved</span>}
                    </label>
                  </li>
                )
              })
            )}
            {waiting && data.services.length > 0 && <li className="pt-1 text-sm text-muted-foreground">Unticked services are marked not approved when you approve.</li>}
            {svc.error && <li role="alert" className="font-bold text-destructive">{svc.error}</li>}
          </Group>
        </>
      )}

      {/* The decision bar stays in view at the bottom. */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-6 border-t border-line bg-card/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {error && <p role="alert" className="mb-2 font-bold text-destructive">{error}</p>}
        {closing && (
          <div className="mb-3">
            <NoteBox
              label={closing === "rejected" ? "Reason for rejecting (staff only)" : "Reason for suspending (staff only)"}
              required
              busy={pending}
              confirm={closing === "rejected" ? "Reject application" : "Suspend caregiver"}
              onConfirm={(t) => run(() => moveStage({ caregiverId, to: closing, note: t }), () => (setClosing(null), closing === "rejected" && waiting ? goNext() : router.refresh()))}
              onCancel={() => setClosing(null)}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {waiting ? (
            <>
              <p className="mr-auto text-base text-muted-foreground">
                {left.length ? (
                  <>
                    <Lock aria-hidden className="mr-1 inline size-4" />
                    Still to do: <span className="font-bold text-foreground">{left.map((l) => l.label).join(", ")}</span>
                  </>
                ) : ticked.length ? (
                  <span className="font-bold text-primary">Everything is done. Ready to approve.</span>
                ) : (
                  "Tick at least one service."
                )}
              </p>
              <button type="button" className={outline} disabled={pending} aria-expanded={closing === "rejected"} onClick={() => setClosing(closing === "rejected" ? null : "rejected")}>Reject…</button>
              <button type="button" className={primary} disabled={!canApprove || pending} onClick={() => run(() => approveCaregiver({ caregiverId, approve: ticked }), goNext)}>
                {canApprove ? <><Check aria-hidden className="size-4" /> Approve caregiver</> : <><Lock aria-hidden className="size-4" /> Approve · {left.length || "tick a service"}{left.length ? " left" : ""}</>}
              </button>
            </>
          ) : stage === "approved" ? (
            <>
              <p className="mr-auto font-bold text-primary">Approved. Receives offers for the ticked services.</p>
              <button type="button" className={outline} disabled={pending} aria-expanded={closing === "suspended"} onClick={() => setClosing(closing === "suspended" ? null : "suspended")}>Suspend…</button>
            </>
          ) : stage === "suspended" ? (
            <>
              <p className="mr-auto font-bold text-amber-800">Suspended. Gets no offers until reinstated.</p>
              <button type="button" className={outline} disabled={pending} aria-expanded={closing === "rejected"} onClick={() => setClosing(closing === "rejected" ? null : "rejected")}>Reject…</button>
              <button type="button" className={primary} disabled={pending || !ticked.length} onClick={() => run(() => approveCaregiver({ caregiverId, approve: ticked }), () => router.refresh())}>Reinstate</button>
            </>
          ) : (
            <p className="mr-auto text-muted-foreground">{stage === "rejected" ? "This application is closed." : "Not sent yet."}</p>
          )}
          {data.next && (
            <button type="button" className={outline} onClick={goNext}>
              Next <span className="sr-only">applicant, {data.next.name}</span> <ArrowRight aria-hidden className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
