"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { releaseUnpaidBooking, startCheckout } from "@/app/account/actions"

export type PayOption = { international: boolean; label: string; hint: string; feeText: string; totalText: string }

/** The card's origin decides the payment and protection fee, so the family chooses it before paying. */
export function PayPanel({ bookingId, options, defaultInternational }: { bookingId: string; options: PayOption[]; defaultInternational: boolean }) {
  const [international, setInternational] = useState(defaultInternational)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const chosen = options.find((o) => o.international === international) ?? options[0]

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-bold">Where was the card you will pay with issued?</legend>
        {options.map((o) => (
          <label
            key={String(o.international)}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-4 ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-foreground"
          >
            <input
              type="radio"
              name="card-origin"
              className="mt-1 size-5 accent-[var(--accent)]"
              checked={international === o.international}
              onChange={() => setInternational(o.international)}
            />
            <span className="flex flex-col">
              <span className="font-bold">{o.label}</span>
              <span className="text-base text-muted-foreground">
                {o.hint} Fee {o.feeText}, total {o.totalText}.
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        type="button"
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null)
            const res = await startCheckout(bookingId, international)
            if (res && !res.ok) setError(res.message ?? "That did not work. Try again.")
          })
        }
      >
        Pay {chosen.totalText}
      </Button>
      <p className="text-base text-muted-foreground">
        You pay on Paystack&apos;s page by card, bank transfer or USSD. Bank transfers can take a few minutes to show here.
      </p>
    </div>
  )
}

/** Before paying, the family can let this caregiver go and choose again from the same list. */
export function ReleaseBooking({ bookingId, firstName }: { bookingId: string; firstName: string }) {
  const [asking, setAsking] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  if (!asking)
    return (
      <Button type="button" variant="link" onClick={() => setAsking(true)}>
        Choose a different caregiver
      </Button>
    )
  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby="release-q">
      <p id="release-q" className="font-bold">
        Let {firstName} go and choose again from your list? You have not paid, so nothing is charged.
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await releaseUnpaidBooking(bookingId)
              if (res && !res.ok) setError(res.message ?? "That did not work. Try again.")
            })
          }
        >
          Yes, choose again
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
          Keep {firstName}
        </Button>
      </div>
    </div>
  )
}

/**
 * After Paystack sends the family back, the booking is confirmed only when Paystack's signed message reaches
 * us. This re-reads the page every few seconds for up to three minutes; it never confirms anything itself.
 */
export function PaymentWatcher() {
  const router = useRouter()
  const [gaveUp, setGaveUp] = useState(false)
  useEffect(() => {
    let n = 0
    const t = setInterval(() => {
      n += 1
      if (n > 36) {
        clearInterval(t)
        setGaveUp(true)
        return
      }
      router.refresh()
    }, 5000)
    return () => clearInterval(t)
  }, [router])
  return (
    <FormMessage tone="info">
      {gaveUp
        ? "We have not heard from Paystack yet. If money left your account, the booking will confirm on its own when Paystack tells us. You do not need to pay again."
        : "Checking your payment with Paystack. This page updates by itself."}
    </FormMessage>
  )
}

export function PrintButton() {
  return (
    <Button type="button" variant="outline" className="print:hidden" onClick={() => window.print()}>
      Print or save as PDF
    </Button>
  )
}
