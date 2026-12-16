"use client"

import { useState, useTransition } from "react"
import { Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { confirmCompletion, raiseFamilyIssue, submitReview } from "@/app/family/actions"

/** The review window: confirm the care went well, or tell us what went wrong. */
export function ReviewWindow({ bookingId, canConfirm, careText }: { bookingId: string; canConfirm: boolean; careText: string }) {
  const [mode, setMode] = useState<"choose" | "issue">("choose")
  const [type, setType] = useState<"complaint" | "dispute">("complaint")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, start] = useTransition()

  if (mode === "choose")
    return (
      <div className="flex flex-col gap-4">
        {message && <FormMessage tone="error">{message}</FormMessage>}
        <div className="flex flex-wrap gap-3">
          {canConfirm && (
            <Button
              type="button"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await confirmCompletion(bookingId)
                  if (!res.ok) setMessage(res.message ?? "That did not go through. Try again.")
                })
              }
            >
              The care went well
            </Button>
          )}
          <Button type="button" variant="outline" disabled={pending} onClick={() => setMode("issue")}>
            Something was wrong
          </Button>
        </div>
      </div>
    )

  return (
    <div className="flex flex-col gap-4">
      {message && <FormMessage tone="error">{message}</FormMessage>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-bold">What would you like us to do?</legend>
        {(
          [
            ["complaint", "Look into it", "A coordinator calls you. The caregiver is paid as normal unless they decide otherwise."],
            ["dispute", "Hold back part of the payment", `Say how much of the ${careText} care price should not go to the caregiver. Only that part is held while we look into it.`],
          ] as const
        ).map(([value, label, hint]) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-3 ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-foreground">
            <input type="radio" name={`issue-type-${bookingId}`} className="mt-1 size-5 accent-[var(--accent)]" checked={type === value} onChange={() => setType(value)} />
            <span className="flex flex-col">
              <span className="font-bold">{label}</span>
              <span className="text-base text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Field id={`issue-desc-${bookingId}`} label="What went wrong?" error={errors.description}>
        {(a) => <Textarea {...a} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </Field>
      {type === "dispute" && (
        <Field id={`issue-amount-${bookingId}`} label="Amount to hold back, in naira" error={errors.amount}>
          {(a) => <Input {...a} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="max-w-48" />}
        </Field>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          loading={pending}
          onClick={() =>
            start(async () => {
              setErrors({})
              setMessage(null)
              const res = await raiseFamilyIssue(bookingId, { type, description, amount })
              if (res.ok) setMode("choose")
              else {
                setErrors(res.fieldErrors ?? {})
                if (res.message) setMessage(res.message)
              }
            })
          }
        >
          Send to a coordinator
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setMode("choose")}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** One to five stars and a short comment, once per completed booking. */
export function ReviewForm({ bookingId, caregiverFirstName }: { bookingId: string; caregiverFirstName: string }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [ratingError, setRatingError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <fieldset aria-describedby={ratingError ? `rating-error-${bookingId}` : undefined}>
        <legend className="mb-2 font-bold">How was the care from {caregiverFirstName}?</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-mist has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring">
              <input type="radio" name={`rating-${bookingId}`} value={n} className="sr-only" checked={rating === n} onChange={() => setRating(n)} />
              <Star aria-hidden className={`size-8 ${n <= rating ? "fill-foreground text-foreground" : "text-muted-foreground"}`} />
              <span className="sr-only">
                {n} {n === 1 ? "star" : "stars"}
              </span>
            </label>
          ))}
        </div>
        {ratingError && (
          <p id={`rating-error-${bookingId}`} className="mt-1 text-base font-bold text-destructive">
            {ratingError}
          </p>
        )}
      </fieldset>
      <Field id={`review-${bookingId}`} label="A few words for other families (optional)" hint="The caregiver and our coordinators can read it. Your name is not shown to the caregiver.">
        {(a) => <Textarea {...a} rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />}
      </Field>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null)
            setRatingError(null)
            if (!rating) return setRatingError("Choose 1 to 5 stars")
            const res = await submitReview(bookingId, rating, comment)
            if (!res.ok) {
              setRatingError(res.fieldErrors?.rating ?? null)
              if (res.message) setError(res.message)
            }
          })
        }
      >
        Send rating
      </Button>
    </div>
  )
}
