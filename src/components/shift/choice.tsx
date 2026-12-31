"use client"

// Radio and checkbox groups for the visit log and incident report: a fieldset with a legend,
// whole-row tap targets, and an error tied to the group.

const row =
  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-3 ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-foreground has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-ring"

// In two columns, an odd last option takes the full row instead of sitting alone.
const spanLast = "sm:[&>:last-child:nth-child(odd)]:col-span-2"

type Option<T extends string> = readonly [T, string] | readonly [T, string, string]

export function RadioGroup<T extends string>({
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  columns,
}: {
  name: string
  legend: string
  hint?: string
  options: readonly Option<T>[]
  value: T | null
  onChange: (v: T) => void
  error?: string
  columns?: boolean
}) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <fieldset aria-describedby={errorId} aria-invalid={error ? true : undefined}>
      <legend className="mb-1 font-bold">{legend}</legend>
      {hint && <p className="mb-2 text-base text-muted-foreground">{hint}</p>}
      <div className={columns ? `grid gap-2 sm:grid-cols-2 ${spanLast}` : "flex flex-col gap-2"}>
        {options.map(([v, label, sub]) => (
          <label key={v} className={row}>
            <input type="radio" name={name} className="mt-1 size-5 shrink-0 accent-[var(--accent)]" checked={value === v} onChange={() => onChange(v)} />
            <span className="flex flex-col">
              <span className={sub ? "font-bold" : undefined}>{label}</span>
              {sub && <span className="text-base text-muted-foreground">{sub}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-base font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function YesNo({ name, legend, hint, value, onChange, error }: { name: string; legend: string; hint?: string; value: boolean | null; onChange: (v: boolean) => void; error?: string }) {
  return (
    <RadioGroup
      name={name}
      legend={legend}
      hint={hint}
      options={[
        ["no", "No"],
        ["yes", "Yes"],
      ]}
      value={value === null ? null : value ? "yes" : "no"}
      onChange={(v) => onChange(v === "yes")}
      error={error}
      columns
    />
  )
}

export function CheckGroup<T extends string>({
  name,
  legend,
  hint,
  options,
  value,
  onChange,
  error,
}: {
  name: string
  legend: string
  hint?: string
  options: readonly (readonly [T, string])[]
  value: T[]
  onChange: (v: T[]) => void
  error?: string
}) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <fieldset aria-describedby={errorId} aria-invalid={error ? true : undefined}>
      <legend className="mb-1 font-bold">{legend}</legend>
      {hint && <p className="mb-2 text-base text-muted-foreground">{hint}</p>}
      <div className={`grid gap-2 sm:grid-cols-2 ${spanLast}`}>
        {options.map(([v, label]) => (
          <label key={v} className={row}>
            <input
              type="checkbox"
              name={name}
              className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
              checked={value.includes(v)}
              onChange={(e) => onChange(e.target.checked ? [...value, v] : value.filter((x) => x !== v))}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-base font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
