"use client"

import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { addReference, removeReference } from "@/app/caregiver/actions"
import { referenceSchema, type ReferenceInput } from "@/lib/validation/caregiver"

type Reference = { id: string; name: string; phone: string; relationship: string }

export function References({ references }: { references: Reference[] }) {
  const form = useForm<ReferenceInput>({
    resolver: zodResolver(referenceSchema),
    defaultValues: { name: "", phone: "", relationship: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, async (values) => {
    const res = await addReference(values)
    if (res.ok) form.reset()
    return res
  })
  const [removing, startRemoving] = useTransition()
  const errors = form.formState.errors

  return (
    <div className="flex flex-col gap-6">
      {references.length > 0 && (
        <ul className="flex flex-col gap-2">
          {references.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-mist px-3 py-2">
              <span className="flex flex-col">
                <span className="font-bold">{r.name}</span>
                <span className="text-base text-muted-foreground">
                  {r.relationship} · {r.phone}
                </span>
              </span>
              <Button
                type="button"
                variant="link"
                disabled={removing}
                onClick={() => startRemoving(async () => void (await removeReference(r.id)))}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {references.length < 3 && (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
          <Field id="refName" label="Their full name" error={errors.name?.message}>
            {(a) => <Input {...a} {...form.register("name")} />}
          </Field>
          <Field id="refPhone" label="Their mobile number" error={errors.phone?.message}>
            {(a) => <Input {...a} type="tel" inputMode="tel" {...form.register("phone")} />}
          </Field>
          <Field
            id="refRelationship"
            label="How you know them"
            hint="For example: former employer, family you worked for, church leader."
            error={errors.relationship?.message}
          >
            {(a) => <Input {...a} {...form.register("relationship")} />}
          </Field>
          <Button type="submit" variant="outline" className="self-start" loading={pending}>
            Add reference
          </Button>
        </form>
      )}
    </div>
  )
}
