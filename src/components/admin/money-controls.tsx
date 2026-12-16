"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { issueRefund, previewRefund, recordOfferAnswer, reopenOffer, resolveFlag, type RefundPreview } from "@/app/admin/bookings/actions"
import { formatNaira } from "@/lib/money"

type Who = "family" | "caregiver" | "other"

/** Two steps: see what the cancellation rules give, then send it. The database checks it all again. */
export function RefundForm({ bookingId }: { bookingId: string }) {
  const [who, setWho] = useState<Who>("family")
  const [noShow, setNoShow] = useState(false)
  const [reason, setReason] = useState("")
  const [amount, setAmount] = useState("")
  const [preview, setPreview] = useState<RefundPreview | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [pending, start] = useTransition()

  const typed = Number(amount.replace(/,/g, ""))
  const amountKobo = who === "other" && amount.trim() && Number.isFinite(typed) ? Math.round(typed * 100) : null
  const sending = who === "other" ? amountKobo : preview?.refundKobo

  function reset() {
    setPreview(null)
    setMessage(null)
  }

  return (
    <div className="flex flex-col gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Field id="who" label="Who cancelled, or why is money going back?">
        {(a) => (
          <Select
            {...a}
            value={who}
            onChange={(e) => {
              setWho(e.target.value as Who)
              reset()
            }}
          >
            <option value="family">The family cancelled</option>
            <option value="caregiver">The caregiver cancelled or did not come</option>
            <option value="other">Something else (you set the amount)</option>
          </Select>
        )}
      </Field>
      {who === "family" && (
        <CheckboxRow
          label="The caregiver arrived and the family was not there"
          description="A no-show uses the last cancellation rule."
          checked={noShow}
          onChange={(e) => {
            setNoShow(e.target.checked)
            reset()
          }}
        />
      )}
      {who === "other" && (
        <Field id="amount" label="Amount to refund, in naira" error={errors.amount}>
          {(a) => <Input {...a} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
      )}
      <Field id="reason" label="Reason" hint="Kept in the audit log." error={errors.reason}>
        {(a) => <Textarea {...a} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>

      {preview && (
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 rounded-lg bg-mist p-4">
          <dt>Paid</dt>
          <dd className="text-right tabular-nums">{formatNaira(preview.paidKobo)}</dd>
          {preview.alreadyRefundedKobo > 0 && (
            <>
              <dt>Already refunded</dt>
              <dd className="text-right tabular-nums">{formatNaira(preview.alreadyRefundedKobo)}</dd>
            </>
          )}
          {preview.caregiverShareKobo !== null && (
            <>
              <dt>Caregiver keeps</dt>
              <dd className="text-right tabular-nums">{formatNaira(preview.caregiverShareKobo)}</dd>
            </>
          )}
          <dt className="font-bold">Refund</dt>
          <dd className="text-right font-bold tabular-nums">{formatNaira(sending ?? 0)}</dd>
          <dd className="col-span-2 text-base text-muted-foreground">{preview.rule}</dd>
        </dl>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          loading={pending && !preview}
          disabled={pending}
          onClick={() =>
            start(async () => {
              setMessage(null)
              const res = await previewRefund({ bookingId, who, noShow })
              if ("preview" in res) setPreview(res.preview)
              else setMessage({ tone: "error", text: res.message ?? "That did not work." })
            })
          }
        >
          Check the amount
        </Button>
        {preview && (
          <Button
            type="button"
            loading={pending}
            disabled={!sending || sending <= 0}
            onClick={() =>
              start(async () => {
                setErrors({})
                const res = await issueRefund({ bookingId, who, noShow: who === "family" && noShow, reason, amountKobo })
                if (res.ok) {
                  setPreview(null)
                  setReason("")
                  setMessage({ tone: "info", text: "Refund sent to Paystack. It shows as sent back when Paystack confirms." })
                } else {
                  setErrors(res.fieldErrors ?? {})
                  if (res.message) setMessage({ tone: "error", text: res.message })
                }
              })
            }
          >
            {who === "other" ? `Refund ${formatNaira(sending ?? 0)}` : `Cancel and refund ${formatNaira(sending ?? 0)}`}
          </Button>
        )}
      </div>
    </div>
  )
}

export function ResolveFlag({ flagId }: { flagId: string }) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-3">
      <Field id={`note-${flagId}`} label="What you found or did" error={error ?? undefined}>
        {(a) => <Textarea {...a} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        loading={pending}
        onClick={() =>
          start(async () => {
            const res = await resolveFlag(flagId, note)
            setError(res.ok ? null : (res.fieldErrors?.note ?? res.message ?? "That did not save."))
          })
        }
      >
        Mark resolved
      </Button>
    </div>
  )
}

/** Offer controls for coordinators: record a phone answer, or send the offer again. */
export function OfferControls({ bookingId, offerId, canReopen }: { bookingId: string; offerId: string | null; canReopen: boolean }) {
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, done: string) =>
    start(async () => {
      const res = await fn()
      setMessage(res.ok ? { tone: "info", text: done } : { tone: "error", text: res.message ?? "That did not save." })
    })

  return (
    <div className="flex flex-col gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      {offerId && (
        <>
          <Field id="offer-reason" label="If they declined, why" hint="Only needed when recording a decline.">
            {(a) => <Input {...a} value={reason} onChange={(e) => setReason(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" loading={pending} onClick={() => run(() => recordOfferAnswer(bookingId, offerId, true, ""), "Recorded as accepted.")}>
              They accepted by phone
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => recordOfferAnswer(bookingId, offerId, false, reason), "Recorded as declined.")}>
              They declined by phone
            </Button>
          </div>
        </>
      )}
      {canReopen && (
        <Button type="button" variant="outline" className="self-start" loading={pending} onClick={() => run(() => reopenOffer(bookingId), "Offer sent again.")}>
          Send the offer again
        </Button>
      )}
    </div>
  )
}
