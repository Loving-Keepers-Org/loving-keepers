"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/ui/password-input"
import { ConfirmMatch, PasswordStrength } from "@/components/ui/password-strength"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/auth"
import { resetPassword } from "@/app/(auth)/actions"

export function ResetPasswordForm() {
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirm: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, resetPassword)
  const errors = form.formState.errors

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <div className="flex flex-col gap-2">
        <Field id="password" label="New password" hint="One you do not use anywhere else." error={errors.password?.message}>
          {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("password")} />}
        </Field>
        <PasswordStrength value={form.watch("password") ?? ""} />
      </div>
      <Field id="confirm" label="Type it again" error={errors.confirm?.message}>
        {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("confirm")} />}
      </Field>
      <ConfirmMatch password={form.watch("password")} confirm={form.watch("confirm")} />
      <Button type="submit" size="full" loading={pending}>
        Save new password
      </Button>
    </form>
  )
}
