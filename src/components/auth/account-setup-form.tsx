"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { accountSetupSchema, type AccountSetupInput } from "@/lib/validation/auth"
import { completeAccountSetup } from "@/app/(auth)/actions"
import { COUNTRIES } from "@/lib/countries"

const ROLES: [AccountSetupInput["role"], string, string][] = [
  ["family", "I want to book care", "For a parent, child or relative, in Lagos or from abroad."],
  ["caregiver", "I want to work as a caregiver", "Registration is free. Next you fill in your application and upload your documents."],
]

export function AccountSetupForm({ role, next }: { role?: AccountSetupInput["role"]; next?: string }) {
  const form = useForm<AccountSetupInput>({
    resolver: zodResolver(accountSetupSchema),
    defaultValues: { role, phone: "", country: "NG", next },
  })
  const { pending, result, onSubmit } = useActionForm(form, completeAccountSetup)
  const errors = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}

      <fieldset aria-describedby={errors.role ? "role-error" : undefined} className="flex flex-col gap-1">
        <legend className="mb-2 font-bold">What brings you to Loving Keepers?</legend>
        {ROLES.map(([value, label, hint]) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-2 py-2.5 hover:bg-mist">
            <input type="radio" value={value} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" {...form.register("role")} />
            <span className="flex flex-col">
              <span className="font-bold">{label}</span>
              <span className="text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
        {errors.role && (
          <p id="role-error" className="text-base font-bold text-destructive">
            {errors.role.message}
          </p>
        )}
      </fieldset>

      <Field
        id="phone"
        label="Mobile number"
        hint="Coordinators use it to reach you about bookings. Outside Nigeria, start with + and your country code."
        error={errors.phone?.message}
      >
        {(a) => <Input {...a} type="tel" autoComplete="tel" inputMode="tel" {...form.register("phone")} />}
      </Field>
      <Field id="country" label="Country you live in" error={errors.country?.message}>
        {(a) => (
          <Select {...a} autoComplete="country" {...form.register("country")}>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Button type="submit" size="full" loading={pending}>
        Continue
      </Button>
    </form>
  )
}
