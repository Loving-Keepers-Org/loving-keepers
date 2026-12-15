"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useActionForm } from "@/hooks/use-action-form"
import { recordConsent } from "@/app/family/actions"
import { CONSENT_BASES, CONSENT_BASIS_LABEL, consentSchema, type ConsentInput } from "@/lib/validation/family"
import type { AGE_BANDS } from "@/lib/validation/family"

export function ConsentForm({
  recipientId,
  recipientName,
  ageBand,
}: {
  recipientId: string
  recipientName: string
  ageBand: (typeof AGE_BANDS)[number]
}) {
  const isChild = ageBand === "infant" || ageBand === "child" || ageBand === "teen"
  const bases = CONSENT_BASES.filter((b) => !(isChild && b === "recipient_consent"))
  const form = useForm<ConsentInput>({
    resolver: zodResolver(consentSchema),
    defaultValues: { ageBand, basis: bases[0], consentBy: "", confirm: false as unknown as true },
  })
  const { pending, result, onSubmit } = useActionForm(form, (v) => recordConsent(recipientId, v))
  const e = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <fieldset aria-describedby={e.basis ? "basis-error" : undefined} className="flex flex-col gap-1">
        <legend className="mb-2 font-bold">How was consent given for {recipientName}&apos;s care?</legend>
        {bases.map((b) => (
          <label key={b} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-mist">
            <input type="radio" value={b} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" {...form.register("basis")} />
            <span>{CONSENT_BASIS_LABEL[b]}</span>
          </label>
        ))}
        {e.basis && (
          <p id="basis-error" className="text-base font-bold text-destructive">
            {e.basis.message}
          </p>
        )}
      </fieldset>
      <Field
        id="consentBy"
        label="Name of the person who gave consent"
        hint={isChild ? "The parent, guardian or person with legal authority." : "This can be them, or you if you hold that authority."}
        error={e.consentBy?.message}
      >
        {(a) => <Input {...a} {...form.register("consentBy")} />}
      </Field>
      <div>
        <CheckboxRow
          label="This is true. I understand Loving Keepers will share their care details only with their caregiver and the coordinators who arrange it."
          aria-invalid={e.confirm ? true : undefined}
          aria-describedby={e.confirm ? "confirm-error" : undefined}
          {...form.register("confirm")}
        />
        {e.confirm && (
          <p id="confirm-error" className="px-2 text-base font-bold text-destructive">
            {e.confirm.message}
          </p>
        )}
      </div>
      <Button type="submit" className="self-start" loading={pending}>
        Record consent
      </Button>
    </form>
  )
}
