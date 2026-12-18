"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { PasswordInput } from "@/components/ui/password-input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { PASSWORD_MIN, resetPasswordSchema, type ResetPasswordInput } from "@/lib/validation/auth"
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
      <Field id="password" label="New password" hint={`At least ${PASSWORD_MIN} characters.`} error={errors.password?.message}>
        {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("password")} />}
      </Field>
      <Field id="confirm" label="Type it again" error={errors.confirm?.message}>
        {(a) => <PasswordInput {...a} autoComplete="new-password" {...form.register("confirm")} />}
      </Field>
      <Button type="submit" size="full" loading={pending}>
        Save new password
      </Button>
    </form>
  )
}
