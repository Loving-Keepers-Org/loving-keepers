"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { checkBankAccount, saveBankDetails } from "@/app/caregiver/actions"
import { bankDetailsSchema, type BankDetailsInput } from "@/lib/validation/caregiver"

// Two steps: the bank tells us whose account it is, the caregiver confirms, then we save.
export function BankDetailsForm({ banks }: { banks: { name: string; code: string }[] }) {
  const router = useRouter()
  const [accountName, setAccountName] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const [saveError, setSaveError] = useState<string | null>(null)

  const form = useForm<BankDetailsInput>({
    resolver: zodResolver(bankDetailsSchema),
    defaultValues: { bankCode: "", accountNumber: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (values) => {
    const res = await checkBankAccount(values)
    if (res.ok && res.accountName) setAccountName(res.accountName)
    return res
  })
  const errors = form.formState.errors

  if (accountName) {
    return (
      <div className="flex flex-col gap-4">
        <p>
          Your bank says this account belongs to <strong>{accountName}</strong>. Is that you?
        </p>
        {saveError && <FormMessage tone="error">{saveError}</FormMessage>}
        <Button
          size="full"
          loading={saving}
          onClick={() =>
            startSaving(async () => {
              const res = await saveBankDetails(form.getValues())
              if (!res.ok) return setSaveError(res.message ?? Object.values(res.fieldErrors ?? {})[0] ?? "We could not save it.")
              router.refresh()
            })
          }
        >
          Yes, pay me into this account
        </Button>
        <Button variant="link" className="self-start" onClick={() => setAccountName(null)}>
          No, change the details
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="bankCode" label="Bank" error={errors.bankCode?.message}>
        {(a) => (
          <Select {...a} {...form.register("bankCode")}>
            <option value="">Choose your bank</option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="accountNumber" label="Account number" hint="10 digits. The account must be in your name." error={errors.accountNumber?.message}>
        {(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="off" className="max-w-xs" {...form.register("accountNumber")} />}
      </Field>
      <Button type="submit" size="full" loading={pending}>
        Check account
      </Button>
    </form>
  )
}
