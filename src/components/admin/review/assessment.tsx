"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, CalendarClock, Check, ClipboardCheck, Video, MapPin } from "lucide-react"
import { cn } from "cn"
import { cancelInterview, recordAssessment, recordCheck, scheduleInterview } from "@/app/admin/caregivers/actions"
import {
  evaluate,
  INTERVIEW_SCORES,
  PRACTICAL_SCORES,
  RED_FLAGS,
  SHEET_VERSION,
  sheetFor,
  type AssessmentKind,
  type Sheet,
} from "@/lib/admin/assessment"
import { Line, NoteBox, outline, primary, quiet, useRun, type State } from "./parts"

// The interview section of the review panel: booking the interview (which emails and texts the
// caregiver) and the two scoring sheets. Sheets in progress are kept on this device until recorded.

export type InterviewBooking = { id: string; startsAt: string; label: string; local: string; mode: "in_person" | "video"; place: string; details: string; past: boolean }

const DEFAULT_DETAILS = "Please bring your original ID and your certificates, and wear comfortable clothes."
const field = "min-h-11 w-full rounded-lg border border-input bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-ring"

// ---------------------------------------------------------------------------
// Booking
// ---------------------------------------------------------------------------

export function InterviewBookingLine({ caregiverId, booking }: { caregiverId: string; booking: InterviewBooking | null }) {
  const [editing, setEditing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const { pending, error, run } = useRun()
  const state: State = booking ? (booking.past ? "waiting" : "done") : "todo"
  const sub = booking ? (
    <>
      {booking.label} · {booking.mode === "video" ? "Video call" : "In person"}
      {booking.past && " · time has passed: record the results below"}
      <span className="block truncate">
        {booking.mode === "video" ? <Video aria-hidden className="mr-1 inline size-4" /> : <MapPin aria-hidden className="mr-1 inline size-4" />}
        {booking.place}
      </span>
    </>
  ) : (
    "Not booked. The caregiver is emailed and texted when you book."
  )
  return (
    <Line
      state={state}
      title="Interview booking"
      sub={sub}
      actions={
        booking ? (
          <>
            <button type="button" className={outline} aria-expanded={editing} onClick={() => (setEditing((v) => !v), setCancelling(false))}>Change</button>
            <button type="button" className={quiet} aria-expanded={cancelling} onClick={() => (setCancelling((v) => !v), setEditing(false))}>Cancel booking</button>
          </>
        ) : (
          <button type="button" className={primary} aria-expanded={editing} onClick={() => setEditing((v) => !v)}><CalendarClock aria-hidden className="size-4" /> Book interview</button>
        )
      }
    >
      {editing && <BookingForm caregiverId={caregiverId} booking={booking} onDone={() => setEditing(false)} />}
      {cancelling && booking && (
        <div className="mt-3 flex flex-col gap-2 rounded-lg bg-mist p-3 sm:flex-row sm:items-center">
          <p className="flex-1">Cancel this interview? The caregiver is told by email and text.</p>
          <div className="flex gap-2">
            <button type="button" className={primary} disabled={pending} onClick={() => run(() => cancelInterview({ caregiverId, interviewId: booking.id }), () => setCancelling(false))}>Cancel interview</button>
            <button type="button" className={quiet} onClick={() => setCancelling(false)}>Keep it</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 font-bold text-destructive">{error}</p>}
    </Line>
  )
}

function BookingForm({ caregiverId, booking, onDone }: { caregiverId: string; booking: InterviewBooking | null; onDone: () => void }) {
  const [date, setDate] = useState(booking?.local.slice(0, 10) ?? "")
  const [time, setTime] = useState(booking?.local.slice(11, 16) ?? "10:00")
  const [mode, setMode] = useState<"in_person" | "video">(booking?.mode ?? "in_person")
  const [place, setPlace] = useState(booking?.place ?? "")
  const [details, setDetails] = useState(booking?.details ?? DEFAULT_DETAILS)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10) // Lagos date

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    setErrors({})
    setMessage(null)
    const res = await scheduleInterview({ caregiverId, startsAt: `${date}T${time}`, mode, place, details })
    setPending(false)
    if (res.ok) onDone()
    else {
      setErrors(res.fieldErrors ?? {})
      setMessage(res.message ?? null)
    }
  }

  return (
    <form onSubmit={submit} className="-ml-11 mt-3 grid gap-4 rounded-lg bg-mist p-4 sm:ml-0 sm:grid-cols-2">
      <div>
        <label htmlFor="iv-date" className="font-bold">Date</label>
        <input id="iv-date" type="date" required min={today} value={date} onChange={(e) => setDate(e.target.value)} className={cn(field, "mt-1")} aria-invalid={Boolean(errors.startsAt)} aria-describedby={errors.startsAt ? "iv-when-error" : undefined} />
      </div>
      <div>
        <label htmlFor="iv-time" className="font-bold">Time <span className="font-normal text-muted-foreground">(Lagos)</span></label>
        <input id="iv-time" type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} className={cn(field, "mt-1")} aria-invalid={Boolean(errors.startsAt)} />
      </div>
      {errors.startsAt && <p id="iv-when-error" className="font-bold text-destructive sm:col-span-2">{errors.startsAt}</p>}
      <fieldset className="sm:col-span-2">
        <legend className="font-bold">How</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {([["in_person", "In person"], ["video", "Video call"]] as const).map(([value, label]) => (
            <label key={value} className={cn("inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 font-bold ring-1", mode === value ? "bg-primary text-primary-foreground ring-primary" : "bg-surface ring-input hover:bg-card")}>
              <input type="radio" name="iv-mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
              {value === "video" ? <Video aria-hidden className="size-4" /> : <MapPin aria-hidden className="size-4" />} {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <label htmlFor="iv-place" className="font-bold">{mode === "video" ? "Video call link" : "Address"}</label>
        <input id="iv-place" required value={place} maxLength={300} onChange={(e) => setPlace(e.target.value)} placeholder={mode === "video" ? "https://meet.google.com/…" : "Office address, with a landmark"} className={cn(field, "mt-1")} aria-invalid={Boolean(errors.place)} aria-describedby={errors.place ? "iv-place-error" : undefined} />
        {errors.place && <p id="iv-place-error" className="mt-1 font-bold text-destructive">{errors.place}</p>}
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="iv-details" className="font-bold">Note for the caregiver</label>
        <textarea id="iv-details" rows={2} value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} className={cn(field, "mt-1 py-2")} />
        <p className="mt-1 text-sm text-muted-foreground">Goes in their email with the time and place. Not in the text message.</p>
      </div>
      {message && <p role="alert" className="font-bold text-destructive sm:col-span-2">{message}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className={primary} disabled={pending}>{booking ? "Save and tell the caregiver" : "Book and tell the caregiver"}</button>
        <button type="button" className={quiet} onClick={onDone}>Cancel</button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
// Scoring sheets
// ---------------------------------------------------------------------------

export type AssessmentItem = {
  kind: AssessmentKind
  label: string
  latest: { result: "pending" | "passed" | "failed"; notes: string; when: string; by: string | null; sheet: Sheet | null } | null
}

const emptySheet = (kind: AssessmentKind, services: string[]): Sheet => ({
  version: SHEET_VERSION,
  kind,
  services,
  items: Object.fromEntries(sheetFor(kind, services).map((i) => [i.key, { score: null, evidence: "" }])),
  redFlags: [],
})

/** A sheet in progress, kept in this browser so a refresh or a click away doesn't lose it. */
function useDraft(key: string, initial: () => Sheet) {
  const [sheet, setSheet] = useState<Sheet>(initial)
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Sheet | null
      const fresh = initial()
      if (saved?.version === SHEET_VERSION && saved.kind === fresh.kind) {
        // Keep saved scores for items still on the sheet (services may have changed since).
        setSheet({ ...fresh, items: Object.fromEntries(Object.keys(fresh.items).map((k) => [k, saved.items[k] ?? fresh.items[k]])), redFlags: saved.redFlags })
        setRestored(true)
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const update = (next: Sheet) => {
    setSheet(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch {}
  }
  const clear = () => {
    try { localStorage.removeItem(key) } catch {}
  }
  return { sheet, update, clear, restored }
}

export function AssessmentLine({ item, caregiverId, services }: { item: AssessmentItem; caregiverId: string; services: { code: string; name: string }[] }) {
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [failing, setFailing] = useState(false)
  const { pending, error, run } = useRun()
  const l = item.latest
  const reopened = l?.result === "pending" && l.notes === "Reopened"
  const state: State = !l || reopened ? "todo" : l.result === "passed" ? "done" : l.result === "failed" ? "failed" : "waiting"
  const verb = item.kind === "interview" ? "Score interview" : "Score assessment"
  const sub = !l || reopened ? "Not done yet" : `${l.result === "passed" ? "Passed" : "Failed"} · ${l.when}${l.by ? ` by ${l.by}` : ""}`

  return (
    <Line
      state={state}
      title={item.label}
      sub={sub}
      actions={
        state === "done" || state === "failed" ? (
          <>
            {l?.sheet && <button type="button" className={outline} aria-expanded={viewing} onClick={() => setViewing((v) => !v)}><ClipboardCheck aria-hidden className="size-4" /> {viewing ? "Hide scores" : "Scores"}</button>}
            <button type="button" className={quiet} disabled={pending} onClick={() => run(() => recordCheck({ caregiverId, checkType: item.kind, result: "pending", providerRef: "", notes: "Reopened" }))}>Undo</button>
          </>
        ) : (
          <>
            <button type="button" className={primary} aria-expanded={open} onClick={() => (setOpen((v) => !v), setFailing(false))}><ClipboardCheck aria-hidden className="size-4" /> {open ? "Close sheet" : verb}</button>
            {!open && <button type="button" className={outline} aria-expanded={failing} onClick={() => setFailing((v) => !v)}>Didn&apos;t attend</button>}
          </>
        )
      }
    >
      {l && !reopened && l.notes && (state === "failed" || viewing) && <p className="mt-1 text-base text-muted-foreground">{l.notes}</p>}
      {viewing && l?.sheet && <SheetView sheet={l.sheet} />}
      {failing && (
        <NoteBox
          label="What happened? Staff only"
          required
          busy={pending}
          confirm="Record as failed"
          onConfirm={(t) => run(() => recordCheck({ caregiverId, checkType: item.kind, result: "failed", providerRef: "", notes: `Didn't attend. ${t}` }), () => setFailing(false))}
          onCancel={() => setFailing(false)}
        />
      )}
      {open && <SheetForm kind={item.kind} caregiverId={caregiverId} services={services} onDone={() => setOpen(false)} />}
      {error && <p role="alert" className="mt-2 font-bold text-destructive">{error}</p>}
    </Line>
  )
}

function ScorePills({ kind, name, value, onChange }: { kind: AssessmentKind; name: string; value: 1 | 2 | 3 | null; onChange: (v: 1 | 2 | 3) => void }) {
  const scale = kind === "interview" ? INTERVIEW_SCORES : PRACTICAL_SCORES
  return (
    <div role="radiogroup" aria-label="Score" className="flex flex-wrap gap-1.5">
      {scale.map((s) => {
        const on = value === s.value
        return (
          <label
            key={s.value}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center rounded-full px-3.5 text-sm font-bold ring-1 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring",
              on ? (s.value === 1 ? "bg-destructive text-white ring-destructive" : s.value === 2 ? "bg-amber-100 text-amber-900 ring-amber-300" : "bg-primary text-primary-foreground ring-primary") : "bg-surface ring-input hover:bg-mist",
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onChange(s.value)} />
            {s.label}
          </label>
        )
      })}
    </div>
  )
}

function SheetForm({ kind, caregiverId, services, onDone }: { kind: AssessmentKind; caregiverId: string; services: { code: string; name: string }[]; onDone: () => void }) {
  const codes = useMemo(() => services.map((s) => s.code), [services])
  const { sheet, update, clear, restored } = useDraft(`lk-sheet:${caregiverId}:${kind}`, () => emptySheet(kind, codes))
  const [notes, setNotes] = useState("")
  const { pending, error, run } = useRun()
  const items = sheetFor(kind, sheet.services)
  const e = evaluate(sheet)
  const nameOf = (code: string) => services.find((s) => s.code === code)?.name ?? code
  const record = (result: "passed" | "failed") => run(() => recordAssessment({ caregiverId, sheet, result, notes: notes.trim() }), () => (clear(), onDone()))

  return (
    <div className="-ml-11 mt-3 rounded-xl bg-mist p-3 sm:ml-0 sm:p-4">
      <p className="text-base text-muted-foreground">
        {kind === "interview"
          ? "Ask about real past situations. Score each answer and write a line of what they said."
          : "Run each task with a doll, a chair, a cushion and gloves. Never on a real client."}
        {restored && " Picked up where you left off on this device."}
      </p>
      <ol className="mt-3 flex flex-col gap-3">
        {items.map((it, n) => {
          const v = sheet.items[it.key] ?? { score: null, evidence: "" }
          const set = (patch: Partial<typeof v>) => update({ ...sheet, items: { ...sheet.items, [it.key]: { ...v, ...patch } } })
          return (
            <li key={it.key} className="rounded-lg bg-surface p-4 ring-1 ring-line">
              <p className="font-bold">{n + 1}. {it.title}{it.for !== "all" && <span className="ml-2 text-sm font-normal text-muted-foreground">{it.for.filter((c) => sheet.services.includes(c)).map(nameOf).join(", ")}</span>}</p>
              <p className="mt-1">{kind === "interview" ? "Ask: " : "Task: "}{it.prompt}</p>
              <p className="mt-1 text-base text-muted-foreground">Look for: {it.lookFor}</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <ScorePills kind={kind} name={`${kind}-${it.key}`} value={v.score} onChange={(score) => set({ score })} />
                <label className="sr-only" htmlFor={`${kind}-${it.key}-ev`}>What they said or did</label>
                <input id={`${kind}-${it.key}-ev`} value={v.evidence} maxLength={500} onChange={(ev) => set({ evidence: ev.target.value })} placeholder="What they said or did" className={cn(field, "min-h-10 flex-1")} />
              </div>
            </li>
          )
        })}
      </ol>

      <fieldset className="mt-4 rounded-lg bg-surface p-4 ring-1 ring-line">
        <legend className="sr-only">Red flags</legend>
        <p className="flex items-center gap-2 font-bold"><AlertTriangle aria-hidden className="size-4 text-destructive" /> Red flags <span className="font-normal text-muted-foreground">(any one fails)</span></p>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {RED_FLAGS.map((f) => {
            const on = sheet.redFlags.includes(f.key)
            return (
              <label key={f.key} className="flex min-h-10 cursor-pointer items-start gap-2 py-1">
                <input type="checkbox" checked={on} onChange={() => update({ ...sheet, redFlags: on ? sheet.redFlags.filter((x) => x !== f.key) : [...sheet.redFlags, f.key] })} className="mt-1 size-4 accent-[var(--destructive)]" />
                <span>{f.label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className={cn("mt-4 rounded-lg p-4", e.outcome === "pass" ? "bg-primary/10" : e.outcome === "fail" ? "bg-destructive/10" : "bg-surface ring-1 ring-line")} aria-live="polite">
        <p className="font-bold">
          {e.outcome === "pass" ? <><Check aria-hidden className="mr-1 inline size-4" /> The scores support a pass.</> : e.outcome === "fail" ? "The scores mean a fail." : `Scored ${e.scored} of ${e.total}.`}
        </p>
        {e.reasons.length > 0 && <ul className="mt-1 list-disc pl-5">{e.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        {e.servicesAtRisk.length > 0 && <p className="mt-2 font-bold">Don&apos;t approve: {e.servicesAtRisk.map(nameOf).join(", ")}. These are unticked for you when you record this.</p>}
      </div>

      <label htmlFor={`${kind}-notes`} className="mt-4 block font-bold">Notes <span className="font-normal text-muted-foreground">(staff only{e.outcome === "fail" ? "" : ", needed to fail"})</span></label>
      <textarea id={`${kind}-notes`} rows={2} value={notes} maxLength={600} onChange={(ev) => setNotes(ev.target.value)} className={cn(field, "mt-1 py-2")} />
      {error && <p role="alert" className="mt-2 font-bold text-destructive">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={pending || e.outcome !== "pass"} onClick={() => record("passed")}><Check aria-hidden className="size-4" /> Record pass</button>
        <button type="button" className={outline} disabled={pending || (e.outcome !== "fail" && !notes.trim())} onClick={() => record("failed")}>Record fail</button>
        <span className="self-center text-sm text-muted-foreground">Saved on this device as you go.</span>
      </div>
    </div>
  )
}

function SheetView({ sheet }: { sheet: Sheet }) {
  const items = sheetFor(sheet.kind, sheet.services)
  const scale = sheet.kind === "interview" ? INTERVIEW_SCORES : PRACTICAL_SCORES
  return (
    <div className="mt-2 rounded-lg bg-mist p-3">
      <ul className="flex flex-col gap-1.5">
        {items.map((it) => {
          const v = sheet.items[it.key]
          const label = scale.find((s) => s.value === v?.score)?.label ?? "Not scored"
          return (
            <li key={it.key} className="grid gap-x-3 sm:grid-cols-[14rem_8rem_1fr]">
              <span className="font-bold">{it.title}</span>
              <span className={cn(v?.score === 1 && "font-bold text-destructive", v?.score === 2 && "text-amber-900")}>{label}</span>
              <span className="text-muted-foreground">{v?.evidence}</span>
            </li>
          )
        })}
      </ul>
      {sheet.redFlags.length > 0 && <p className="mt-2 font-bold text-destructive">Red flags: {RED_FLAGS.filter((f) => sheet.redFlags.includes(f.key)).map((f) => f.label).join("; ")}</p>}
    </div>
  )
}
