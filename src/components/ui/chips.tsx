"use client"

import { useState } from "react"
import { Check } from "lucide-react"
import { Textarea } from "./textarea"

/** Short choices as pills that wrap, for radio (one) or checkbox (many). An option may carry a full label for screen readers. */
export function Chips<T extends string>({
  type,
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  error,
}: {
  type: "radio" | "checkbox"
  name: string
  legend: string
  hint?: string
  options: readonly (readonly [T, string] | readonly [T, string, string])[]
  value: T[]
  onChange: (v: T[]) => void
  error?: string
}) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <fieldset aria-describedby={errorId} aria-invalid={error ? true : undefined}>
      <legend className="mb-1 font-bold">{legend}</legend>
      {hint && <p className="mb-2 text-base text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([v, label, full]) => {
          const on = value.includes(v)
          return (
            <label
              key={v}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-surface px-4 py-2 ring-1 ring-line transition-colors hover:ring-foreground has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:checked]:ring-accent has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type={type}
                name={name}
                className="sr-only"
                checked={on}
                onChange={(e) => onChange(type === "radio" ? [v] : e.target.checked ? [...value, v] : value.filter((x) => x !== v))}
              />
              {on && <Check aria-hidden className="-ml-1 size-4" />}
              {full ? (
                <>
                  <span aria-hidden>{label}</span>
                  <span className="sr-only">{full}</span>
                </>
              ) : (
                label
              )}
            </label>
          )
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-base font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** A reason picked from chips, with room for more detail. Gives one string: "Too far: it is two buses away". */
export function ReasonPicker({
  id,
  legend,
  reasons,
  onChange,
  error,
  detailLabel = "Anything to add? (optional)",
}: {
  id: string
  legend: string
  reasons: readonly string[]
  onChange: (reason: string) => void
  error?: string
  detailLabel?: string
}) {
  const [picked, setPicked] = useState("")
  const [detail, setDetail] = useState("")
  const emit = (p: string, d: string) => onChange([p, d.trim()].filter(Boolean).join(": "))
  return (
    <div className="flex flex-col gap-3">
      <Chips
        type="radio"
        name={id}
        legend={legend}
        options={reasons.map((r) => [r, r] as const)}
        value={picked ? [picked] : []}
        onChange={([v]) => {
          setPicked(v)
          emit(v, detail)
        }}
        error={error}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-detail`} className="font-bold">
          {picked === "Something else" ? "Tell us more" : detailLabel}
        </label>
        <Textarea
          id={`${id}-detail`}
          rows={2}
          maxLength={400}
          value={detail}
          onChange={(e) => {
            setDetail(e.target.value)
            emit(picked, e.target.value)
          }}
        />
      </div>
    </div>
  )
}
