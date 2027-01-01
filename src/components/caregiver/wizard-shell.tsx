import Link from "next/link"
import { Check } from "lucide-react"
import { cn } from "cn"
import { Band, Lift } from "@/components/portal/band"
import { STEPS, stepHref, stepIsDone, type StepSlug } from "@/lib/caregiver/steps"

// The caregiver application: a dark band with the step and a progress bar you can jump along,
// then the step's cards laid over it.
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
      <Band eyebrow={`Step ${index + 1} of ${STEPS.length} · saved as you go`} title={step.title}>
        {intro && <div className="mt-1 max-w-2xl text-white/75">{intro}</div>}
        <nav aria-label="Application steps" className="mt-5">
          <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {STEPS.map((s, i) => {
              const done = s.slug !== "review" && stepIsDone(s.slug, missing)
              const isCurrent = s.slug === current
              return (
                <li key={s.slug}>
                  <Link href={stepHref(s.slug)} aria-current={isCurrent ? "step" : undefined} className="group flex flex-col gap-2 rounded-lg py-1 focus-visible:outline-white">
                    <span className={cn("h-1.5 rounded-full transition-colors", isCurrent ? "bg-white" : done ? "bg-[#7fd1c7]" : "bg-white/20 group-hover:bg-white/35")} />
                    <span className={cn("hidden items-center gap-1 text-sm sm:flex", isCurrent ? "font-bold text-white" : "text-white/70 group-hover:text-white")}>
                      {done && <Check aria-hidden className="size-4 shrink-0 text-[#7fd1c7]" />}
                      <span className="truncate">{s.title}</span>
                    </span>
                    <span className="sr-only sm:hidden">
                      {i + 1}. {s.title}
                    </span>
                    {done && <span className="sr-only">(done)</span>}
                  </Link>
                </li>
              )
            })}
          </ol>
        </nav>
      </Band>
      <Lift className="gap-6">{children}</Lift>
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
