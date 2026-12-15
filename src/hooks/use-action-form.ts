"use client"

import { useState, useTransition } from "react"
import type { FieldValues, Path, UseFormReturn } from "react-hook-form"
import type { ActionResult } from "@/lib/validation/auth"

/**
 * Submits a React Hook Form form to a server action. The browser checks the shared Zod schema
 * first; the server checks it again. Field errors from the server land beside their fields.
 * `pending` disables the submit button so a form cannot be sent twice.
 */
export function useActionForm<T extends FieldValues>(
  form: UseFormReturn<T>,
  action: (values: T) => Promise<ActionResult | void>,
) {
  const [pending, startTransition] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)

  const onSubmit = form.handleSubmit((values) => {
    setResult(null)
    startTransition(async () => {
      const res = await action(values) // a redirect navigates away and returns nothing
      if (!res) return
      setResult(res)
      for (const [name, message] of Object.entries(res.fieldErrors ?? {})) {
        form.setError(name as Path<T>, { message }, { shouldFocus: true })
      }
    })
  })

  return { pending, result, onSubmit }
}
