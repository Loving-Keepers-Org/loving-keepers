"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { CountryAndPhone } from "@/components/auth/country-and-phone"
import { accountSetupSchema, type AccountSetupInput } from "@/lib/validation/auth"
import { completeAccountSetup } from "@/app/(auth)/actions"

const ROLES: [AccountSetupInput["role"], string, string][] = [
  ["family", "I want to book care", "For yourself, a parent, a child or a relative, in Nigeria or from abroad."],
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

      <fieldset aria-describedby={errors.role ? "role-error" : undefined} className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">What brings you to Loving Keepers?</legend>
        {ROLES.map(([value, label, hint]) => (
          <label
            key={value}
            className="flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl bg-surface px-4 py-3.5 ring-1 ring-line transition-[box-shadow,background-color] hover:ring-foreground has-checked:bg-mist has-checked:ring-2 has-checked:ring-foreground"
          >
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

      <CountryAndPhone
        country={form.watch("country")}
        phone={form.watch("phone")}
        onCountry={(v) => form.setValue("country", v, { shouldValidate: form.formState.isSubmitted })}
        onPhone={(v) => form.setValue("phone", v, { shouldValidate: form.formState.isSubmitted })}
        errors={{ country: errors.country?.message, phone: errors.phone?.message }}
      />

      <Button type="submit" size="full" loading={pending}>
        Continue
      </Button>
    </form>
  )
}
