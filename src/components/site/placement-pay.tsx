"use client"

import { useState, useTransition } from "react"
import { startPlacementCheckout } from "@/app/(site)/placement/pay/actions"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { FormMessage } from "@/components/ui/field"

/** Agree to the placement terms, then go to Paystack. */
export function PlacementPayButton({ token }: { token: string }) {
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [termsError, setTermsError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div>
        <CheckboxRow label="I agree to the placement terms above" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} aria-describedby={termsError ? "terms-error" : undefined} />
        {termsError && (
          <p id="terms-error" className="text-base font-bold text-destructive">
            {termsError}
          </p>
        )}
      </div>
      <Button
        type="button"
        className="self-start"
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null)
            setTermsError(null)
            const res = await startPlacementCheckout(token, agreed)
            if (res && !res.ok) {
              setTermsError(res.fieldErrors?.terms ?? null)
              if (res.message) setError(res.message)
            }
          })
        }
      >
        Pay securely with Paystack
      </Button>
      <p className="text-base text-muted-foreground">Card, bank transfer or USSD. You will come back here once it is done.</p>
    </div>
  )
}
