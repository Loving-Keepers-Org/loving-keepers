import Link from "next/link"
import { Check } from "lucide-react"
import { STEPS, stepHref, stepIsDone, type StepSlug } from "@/lib/caregiver/steps"

export function WizardShell({
  current,
  missing,
  intro,
  children,
}: {
  current: StepSlug
  missing: string[]
  intro?: React.ReactNode
  children: React.ReactNode
}) {
  const index = STEPS.findIndex((s) => s.slug === current)
  const step = STEPS[index]
  return (
    <>
      <nav aria-label="Application steps" className="mb-8">
        <p className="text-base text-muted-foreground">
          Step {index + 1} of {STEPS.length}. Your answers are saved as you go.
        </p>
        <ol className="mt-3 flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const done = s.slug !== "review" && stepIsDone(s.slug, missing)
            const isCurrent = s.slug === current
            return (
              <li key={s.slug}>
                <Link
                  href={stepHref(s.slug)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={
                    "inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-base " +
                    (isCurrent ? "bg-foreground font-bold text-background" : "bg-card hover:bg-mist")
                  }
                >
                  {done && <Check aria-hidden className="size-4" />}
                  <span>
                    {i + 1}. {s.title}
                  </span>
                  {done && <span className="sr-only">(done)</span>}
                </Link>
              </li>
            )
          })}
        </ol>
      </nav>
      <h1 className="text-3xl">{step.title}</h1>
      {intro && <div className="mt-3 text-muted-foreground">{intro}</div>}
      <div className="mt-8 flex flex-col gap-8">{children}</div>
    </>
  )
}

export function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl bg-card p-5 sm:p-6">
      {title && <h2 className="mb-4 text-xl">{title}</h2>}
      {children}
    </section>
  )
}
