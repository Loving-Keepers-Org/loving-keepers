"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { askFamily, recordAnswer, startReview } from "@/app/admin/requests/actions"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"
import type { ActionResult } from "@/lib/validation/auth"

/** Tells the family a coordinator has started on their request. */
export function StartReviewButton({ requestId }: { requestId: string }) {
  const [result, setResult] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" className="self-start" loading={pending} onClick={() => start(async () => setResult(await startReview(requestId)))}>
        Mark as under review
      </Button>
      {result && <FormMessage tone="error">{result.message ?? "That did not save. Try again."}</FormMessage>}
    </div>
  )
}

export function AskFamilyForm({ requestId }: { requestId: string }) {
  const [openForm, setOpenForm] = useState(false)
  const form = useForm<{ question: string }>({ defaultValues: { question: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => askFamily(requestId, v.question))
  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>
  if (!openForm)
    return (
      <Button type="button" variant="outline" onClick={() => setOpenForm(true)}>
        Ask the family for more information
      </Button>
    )
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field
        id="question"
        label="Your question"
        hint="The family sees this on their request page and in an email. The request shows as needing more information until it is answered."
        error={form.formState.errors.question?.message}
      >
        {(a) => <Textarea {...a} rows={3} maxLength={1000} {...form.register("question")} />}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending}>
          Send the question
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpenForm(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** For an answer the family gave by phone or another way. */
export function RecordAnswerForm({ requestId, questionId }: { requestId: string; questionId: string }) {
  const [openForm, setOpenForm] = useState(false)
  const form = useForm<{ answer: string }>({ defaultValues: { answer: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => recordAnswer(requestId, questionId, v.answer))
  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>
  if (!openForm)
    return (
      <Button type="button" variant="link" onClick={() => setOpenForm(true)}>
        They answered by phone: record it
      </Button>
    )
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="answer" label="What the family told you" error={form.formState.errors.answer?.message}>
        {(a) => <Textarea {...a} rows={3} maxLength={2000} {...form.register("answer")} />}
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="outline" loading={pending}>
          Record the answer
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpenForm(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
