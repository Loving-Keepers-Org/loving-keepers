"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { acceptQuote, declineQuote } from "@/app/account/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Dropdown } from "@/components/ui/pickers"
import { ReasonPicker } from "@/components/ui/chips"
import type { ActionResult } from "@/lib/validation/auth"

/** Accept (for one of the people the family cares for) or decline a quote. */
export function QuoteAnswer({ quoteId, recipients }: { quoteId: string; recipients: { id: string; name: string; ready: boolean }[] }) {
  const [recipientId, setRecipientId] = useState(recipients.length === 1 ? recipients[0].id : "")
  const [terms, setTerms] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState("")
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const errors = result?.fieldErrors ?? {}

  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>

  const chosen = recipients.find((r) => r.id === recipientId)

  if (declining) {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => setResult(await declineQuote(quoteId, reason)))
        }}
      >
        <ReasonPicker
          id="decline-reason"
          legend="Why doesn't this quote work for you? (optional)"
          reasons={["The price is too high", "Our dates or needs changed", "We found care elsewhere", "Something else"]}
          onChange={setReason}
        />
        {result && !result.ok && <FormMessage tone="error">{result.message}</FormMessage>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="outline" loading={pending}>
            Decline the quote
          </Button>
          <Button type="button" variant="ghost" onClick={() => setDeclining(false)}>
            Go back
          </Button>
        </div>
      </form>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!recipientId) return setResult({ ok: false, fieldErrors: { recipientId: "Choose who the care is for" } })
        if (!terms) return setResult({ ok: false, fieldErrors: { terms: "Tick the box to agree to the terms" } })
        start(async () => setResult(await acceptQuote(quoteId, recipientId, terms)))
      }}
    >
      {recipients.length === 0 ? (
        <p>
          First,{" "}
          <Link href="/account/people/new" className="font-bold underline underline-offset-4">
            add the person who needs care
          </Link>{" "}
          and record their consent. Then come back to this page to accept.
        </p>
      ) : (
        <Field id="quote-recipient" label="Who is the care for?" error={errors.recipientId}>
          {(a) => (
            <Dropdown
              {...a}
              value={recipientId}
              onChange={setRecipientId}
              options={recipients.map((r) => ({ value: r.id, label: r.name, hint: r.ready ? undefined : "Consent not recorded yet" }))}
              placeholder="Choose a person"
            />
          )}
        </Field>
      )}
      {chosen && !chosen.ready && (
        <p className="rounded-xl bg-mist p-4">
          Record {chosen.name}&apos;s consent before you accept.{" "}
          <Link href={`/account/people/${chosen.id}`} className="font-bold underline underline-offset-4">
            Open their details
          </Link>
        </p>
      )}
      <div>
        <CheckboxRow
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          aria-invalid={!!errors.terms}
          aria-describedby={errors.terms ? "quote-terms-error" : undefined}
          label={
            <>
              I agree to the{" "}
              <Link href="/terms" className="underline underline-offset-4" target="_blank">
                terms
              </Link>
              , and I understand Loving Keepers provides non-clinical care.
            </>
          }
        />
        {errors.terms && (
          <p id="quote-terms-error" className="text-base font-bold text-destructive">
            {errors.terms}
          </p>
        )}
      </div>
      {result && !result.ok && result.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending} disabled={recipients.length === 0}>
          Accept the quote
        </Button>
        <Button type="button" variant="ghost" onClick={() => setDeclining(true)}>
          Decline
        </Button>
      </div>
    </form>
  )
}
