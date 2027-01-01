"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"
import { savePassport } from "@/app/account/actions"
import { PASSPORT_FIELDS, passportSchema, type PassportInput } from "@/lib/validation/family"

export function PassportForm({ recipientId, defaults }: { recipientId: string; defaults: PassportInput }) {
  const form = useForm<PassportInput>({ resolver: zodResolver(passportSchema), defaultValues: defaults })
  const { pending, result, onSubmit } = useActionForm(form, (v) => savePassport(recipientId, v))
  const e = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {PASSPORT_FIELDS.map((f) => (
        <Field key={f.key} id={f.key} label={f.label} hint={f.hint} error={e[f.key]?.message}>
          {(a) => <Textarea {...a} {...form.register(f.key)} />}
        </Field>
      ))}
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      <Button type="submit" className="self-start" loading={pending}>
        Save passport
      </Button>
    </form>
  )
}
