"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { codeSchema, type CodeInput } from "@/lib/validation/auth"
import { startEnrolment, verifyTwoStep, type Enrolment } from "@/app/staff/two-step/actions"

function CodeForm({ factorId, label, reset = false }: { factorId: string; label: string; reset?: boolean }) {
  const form = useForm<CodeInput>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => verifyTwoStep({ factorId, code: v.code, reset }))
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="code" label="6-digit code from your authenticator app" error={form.formState.errors.code?.message}>
        {(a) => (
          <Input
            {...a}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-xl tracking-[0.3em]"
            {...form.register("code")}
          />
        )}
      </Field>
      <Button type="submit" size="full" loading={pending}>
        {label}
      </Button>
    </form>
  )
}

/** Staff who already set up an authenticator app enter a code. */
export function TwoStepChallenge({ factorId, reset = false }: { factorId: string; reset?: boolean }) {
  return <CodeForm factorId={factorId} reset={reset} label={reset ? "Continue to your new password" : "Continue to the admin console"} />
}

/** First sign-in: scan a QR code, then confirm with a code. */
export function TwoStepEnrol() {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null)
  const [starting, start] = useTransition()

  if (!enrolment?.ok) {
    return (
      <div className="flex flex-col gap-5">
        {enrolment?.message && <FormMessage tone="error">{enrolment.message}</FormMessage>}
        <p>
          You need an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password.
        </p>
        <Button size="full" loading={starting} onClick={() => start(async () => setEnrolment(await startEnrolment()))}>
          Set up two-step sign-in
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex list-decimal flex-col gap-2 pl-6">
        <li>Open your authenticator app and add a new account.</li>
        <li>Scan this code with it.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      {/* Supabase returns the QR code as an SVG data URL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={enrolment.qrCode}
        alt="QR code for your authenticator app"
        width={200}
        height={200}
        className="self-center rounded-md bg-white p-2"
      />
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4">
          Can&apos;t scan it? Type this key instead
        </summary>
        <code className="mt-2 block rounded-md bg-mist p-3 text-base break-all">{enrolment.secret}</code>
      </details>
      <CodeForm factorId={enrolment.factorId!} label="Turn on two-step sign-in" />
    </div>
  )
}
