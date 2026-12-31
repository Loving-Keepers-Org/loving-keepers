"use client"

import { useForm } from "react-hook-form"
import { answerQuestion } from "@/app/family/actions"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useActionForm } from "@/hooks/use-action-form"

/** The family's answer to a coordinator's question about their request. */
export function AnswerQuestionForm({ questionId }: { questionId: string }) {
  const form = useForm<{ answer: string }>({ defaultValues: { answer: "" } })
  const { pending, result, onSubmit } = useActionForm(form, (v) => answerQuestion(questionId, v.answer))
  if (result?.ok) return <FormMessage tone="info">{result.message}</FormMessage>
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {result?.message && <FormMessage tone="error">{result.message}</FormMessage>}
      <Field id="answer" label="Your answer" error={form.formState.errors.answer?.message}>
        {(a) => <Textarea {...a} rows={4} maxLength={2000} {...form.register("answer")} />}
      </Field>
      <Button type="submit" className="self-start" loading={pending}>
        Send your answer
      </Button>
    </form>
  )
}
