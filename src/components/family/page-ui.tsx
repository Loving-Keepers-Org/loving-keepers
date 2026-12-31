import Link from "next/link"
import { Check, ChevronLeft, type LucideIcon } from "lucide-react"
import { cn } from "cn"

// Building blocks for the family pages: a back link, the page title, a "what happens next" card,
// a progress tracker, cards and labelled facts.

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-muted-foreground hover:text-foreground">
      <ChevronLeft aria-hidden className="size-5" />
      {children}
    </Link>
  )
}

export function PageTitle({ eyebrow, title, badge }: { eyebrow?: string; title: string; badge?: React.ReactNode }) {
  return (
    <div className="mt-1">
      {eyebrow && <p className="text-muted-foreground">{eyebrow}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-3xl">{title}</h1>
        {badge}
      </div>
    </div>
  )
}

export function Pill({ tone = "quiet", children }: { tone?: "act" | "ok" | "warn" | "bad" | "quiet"; children: React.ReactNode }) {
  const t = { act: "bg-tint-marigold", ok: "bg-tint-sky", warn: "bg-tint-marigold", bad: "bg-tint-coral", quiet: "bg-mist text-muted-foreground" }[tone]
  return <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap", t)}>{children}</span>
}

/** The main status card. "act" is for when the family needs to do something. */
export function Hero({ eyebrow, title, tone, children }: { eyebrow?: string; title: string; tone: "act" | "calm"; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-2xl p-5 sm:p-6", tone === "act" ? "bg-accent text-white" : "bg-tint-sky")}>
      {eyebrow && <p className={cn("text-sm font-bold tracking-[0.12em] uppercase", tone === "act" ? "text-white/80" : "text-foreground/70")}>{eyebrow}</p>}
      <h2 className={cn("mt-1 text-2xl", tone === "act" && "text-white")}>{title}</h2>
      <div className="mt-2 max-w-prose">{children}</div>
    </section>
  )
}

/** A button-like link for use inside a Hero. */
export function HeroLink({ href, tone, children }: { href: string; tone: "act" | "calm"; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "mt-4 inline-flex min-h-11 items-center rounded-full px-5 font-bold",
        tone === "act" ? "bg-white text-foreground hover:bg-mist" : "bg-accent text-white hover:bg-accent-hover",
      )}
    >
      {children}
    </Link>
  )
}

/** Steps in order, the current one highlighted: down the page on phones, across on wider screens. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Progress" className="flex flex-col gap-0 sm:flex-row sm:gap-2">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "now" : "later"
        return (
          <li key={label} aria-current={state === "now" ? "step" : undefined} className="relative flex items-center gap-3 pb-3 sm:flex-1 sm:flex-col sm:items-start sm:gap-2 sm:pb-0">
            {i < steps.length - 1 && <span aria-hidden className={cn("absolute top-8 left-3.5 h-[calc(100%-1.75rem)] w-0.5 sm:top-3.5 sm:left-9 sm:h-0.5 sm:w-[calc(100%-2.5rem)]", i < current ? "bg-accent" : "bg-line")} />}
            <span
              aria-hidden
              className={cn(
                "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                state === "done" && "bg-accent text-white",
                state === "now" && "bg-surface text-accent ring-2 ring-accent",
                state === "later" && "bg-surface text-muted-foreground ring-1 ring-line",
              )}
            >
              {state === "done" ? <Check className="size-4" /> : i + 1}
            </span>
            <span className={cn("text-base leading-snug", state === "now" ? "font-bold" : state === "later" ? "text-muted-foreground" : "")}>
              {state === "done" && <span className="sr-only">Done: </span>}
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function Card({ title, icon: Icon, action, id, className, children }: { title?: string; icon?: LucideIcon; action?: React.ReactNode; id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-24 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6", className)}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2.5 text-xl">
            {Icon && (
              <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-full bg-mist">
                <Icon className="size-5" />
              </span>
            )}
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Facts({ children }: { children: React.ReactNode }) {
  return <dl className="flex flex-col divide-y divide-line">{children}</dl>
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-sm font-bold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** Main column with a narrower side column on wide screens. */
export function TwoCol({ main, side, sideFirst }: { main: React.ReactNode; side: React.ReactNode; sideFirst?: boolean }) {
  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <aside className={cn("flex min-w-0 flex-col gap-6 lg:sticky lg:top-24", sideFirst && "max-lg:order-first")}>{side}</aside>
    </div>
  )
}
