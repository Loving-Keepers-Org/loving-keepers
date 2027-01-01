"use client"

import { useEffect, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneField } from "@/components/ui/phone-field"
import { Field, FormMessage } from "@/components/ui/field"
import { useActionForm } from "@/hooks/use-action-form"
import { codeSchema, phoneSchema, type ActionResult } from "@/lib/validation/auth"
import { sendPhoneCode, verifyPhoneCode } from "@/app/(auth)/actions"

const RESEND_SECONDS = 60
const schema = phoneSchema.extend(codeSchema.shape)
type Values = z.infer<typeof schema>

// Two stages on one screen: send a code to the number, then type the code in.
export function VerifyPhoneForm({
  initialPhone,
  verify = verifyPhoneCode,
  submitLabel = "Verify my number",
  compact,
}: {
  initialPhone: string
  /** The second step. By default it finishes sign-up and moves on; account settings pass one that stays. */
  verify?: (values: Values) => Promise<ActionResult | void>
  submitLabel?: string
  /** Normal-width buttons, for use inside a settings card. */
  compact?: boolean
}) {
  const [sent, setSent] = useState<ActionResult | null>(null)
  const [sending, startSending] = useTransition()
  const [wait, setWait] = useState(0)

  const form = useForm<Values>({
    resolver: zodResolver(sent?.ok ? schema : phoneSchema.extend({ code: z.string() })),
    defaultValues: { phone: initialPhone, code: "" },
  })
  const { pending, result, onSubmit } = useActionForm(form, verify)
  const errors = form.formState.errors

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const send = form.handleSubmit(({ phone }) =>
    startSending(async () => {
      const res = await sendPhoneCode({ phone })
      setSent(res)
      if (res.fieldErrors?.phone) form.setError("phone", { message: res.fieldErrors.phone })
      if (res.ok) setWait(RESEND_SECONDS)
    }),
  )

  return (
    <form onSubmit={sent?.ok ? onSubmit : send} noValidate className="flex flex-col gap-5">
      {sent && !sent.ok && sent.message && <FormMessage tone="error">{sent.message}</FormMessage>}
      {sent?.ok && <FormMessage tone="info">{sent.message}</FormMessage>}
      {result?.message && <FormMessage tone={result.ok ? "info" : "error"}>{result.message}</FormMessage>}

      <Field float="fixed" id="phone" label="Mobile number" error={errors.phone?.message}>
        {(a) => (
          <PhoneField {...a} value={form.watch("phone")} readOnly={sent?.ok} onChange={(v) => form.setValue("phone", v, { shouldValidate: form.formState.isSubmitted })} />
        )}
      </Field>

      {sent?.ok ? (
        <>
          <Field id="code" label="6-digit code" error={errors.code?.message}>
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
          <Button type="submit" size={compact ? "default" : "full"} loading={pending}>
            {submitLabel}
          </Button>
          <div className="flex flex-wrap gap-x-6">
            <Button type="button" variant="link" disabled={wait > 0 || sending} onClick={() => send()}>
              {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
            </Button>
            <Button type="button" variant="link" onClick={() => { setSent(null); form.setValue("code", "") }}>
              Change number
            </Button>
          </div>
        </>
      ) : (
        <Button type="submit" size={compact ? "default" : "full"} loading={sending} className={compact ? "self-start" : undefined}>
          Text me a code
        </Button>
      )}
    </form>
  )
}
