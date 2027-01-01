"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"
import { saveRecipient } from "@/app/account/actions"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { AGE_BANDS, AGE_BAND_LABEL, LANGUAGES, recipientSchema, type RecipientInput } from "@/lib/validation/family"

export function RecipientForm({
  id,
  defaults,
  areas,
}: {
  id: string | null
  defaults: RecipientInput
  areas: { id: string; name: string }[]
}) {
  const form = useForm<RecipientInput>({ resolver: zodResolver(recipientSchema), defaultValues: defaults })
  const { pending, result, onSubmit } = useActionForm(form, (v) => saveRecipient(id, v))
  const e = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}
      {result?.ok && !result.message && <FormMessage tone="info">Details saved.</FormMessage>}
      <Field id="name" label="Their name" hint="The name the caregiver should call them." error={e.name?.message}>
        {(a) => <Input {...a} autoComplete="off" {...form.register("name")} />}
      </Field>
      <Field id="ageBand" label="Age group" error={e.ageBand?.message}>
        {(a) => (
          <Select {...a} {...form.register("ageBand")}>
            <option value="">Choose</option>
            {AGE_BANDS.map((b) => (
              <option key={b} value={b}>
                {AGE_BAND_LABEL[b]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="areaId" label="Area" hint="Where the care will happen." error={e.areaId?.message}>
        {(a) => (
          <Select {...a} {...form.register("areaId")}>
            <option value="">Choose</option>
            {areas.map((ar) => (
              <option key={ar.id} value={ar.id}>
                {ar.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        id="address"
        label="Full address"
        hint="Only shared with a caregiver once a booking is paid."
        error={e.address?.message}
      >
        {(a) => <Textarea {...a} rows={2} autoComplete="street-address" {...form.register("address")} />}
      </Field>
      <Field
        id="healthNotes"
        label="Health and wellbeing notes (optional)"
        hint="Conditions, allergies or medicines the caregiver should know about. Caregivers do not give medical or nursing care."
        error={e.healthNotes?.message}
      >
        {(a) => <Textarea {...a} {...form.register("healthNotes")} />}
      </Field>
      <Field
        id="mobilityNotes"
        label="Moving around (optional)"
        hint="For example: walks with a stick, needs help on stairs."
        error={e.mobilityNotes?.message}
      >
        {(a) => <Textarea {...a} rows={3} {...form.register("mobilityNotes")} />}
      </Field>
      <Field
        id="routines"
        label="Daily routine (optional)"
        hint="Meal times, rest, prayer, favourite activities."
        error={e.routines?.message}
      >
        {(a) => <Textarea {...a} rows={3} {...form.register("routines")} />}
      </Field>
      <fieldset className="flex flex-col">
        <legend className="mb-1 font-bold">Languages spoken at home (optional)</legend>
        <p className="mb-2 text-base text-muted-foreground">We look for a caregiver who speaks at least one of them.</p>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {LANGUAGES.map((l) => (
            <CheckboxRow key={l} label={l} value={l} {...form.register("languages")} />
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-3 text-lg font-bold">Emergency contact</legend>
        <Field id="emergencyContactName" label="Name" error={e.emergencyContactName?.message}>
          {(a) => <Input {...a} {...form.register("emergencyContactName")} />}
        </Field>
        <Field
          id="emergencyContactPhone"
          label="Mobile number"
          hint="Someone who can be reached quickly and is near them."
          error={e.emergencyContactPhone?.message}
        >
          {(a) => <Input {...a} type="tel" inputMode="tel" autoComplete="tel" {...form.register("emergencyContactPhone")} />}
        </Field>
      </fieldset>
      <Button type="submit" className="self-start" loading={pending}>
        {id ? "Save details" : "Add this person"}
      </Button>
    </form>
  )
}
