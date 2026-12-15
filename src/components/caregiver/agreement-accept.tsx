"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { FormMessage } from "@/components/ui/field"
import { acceptAgreement } from "@/app/caregiver/actions"

export function AgreementAccept({ version }: { version: string }) {
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-4">
      <CheckboxRow
        label="I have read this agreement and I accept it."
        checked={agreed}
        onChange={(e) => setAgreed(e.target.checked)}
      />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Button
        size="full"
        loading={pending}
        onClick={() => {
          if (!agreed) return setError("Tick the box to accept the agreement.")
          setError(null)
          start(async () => {
            const res = await acceptAgreement(version)
            if (res && !res.ok) setError(res.message ?? "We could not save your acceptance.")
          })
        }}
      >
        Accept the agreement
      </Button>
    </div>
  )
}
