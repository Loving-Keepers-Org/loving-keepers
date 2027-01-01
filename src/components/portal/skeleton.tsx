import { cn } from "cn"

// Loading placeholders: grey shapes of the page that pulse until it arrives, so nothing jumps when
// the real content lands. Screen readers hear "Loading" once.

const bone = "animate-pulse rounded-lg bg-line/70 motion-reduce:animate-none"

export function Bone({ className }: { className?: string }) {
  return <div aria-hidden className={cn(bone, className)} />
}

function Rows({ n = 3 }: { n?: number }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-card p-5 ring-1 ring-line">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Bone className="size-12 shrink-0 rounded-xl" />
          <div className="flex-1">
            <Bone className="h-4 w-1/2" />
            <Bone className="mt-2 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Customer and caregiver pages: the dark header band, a card laid on it, then a list. */
export function BandSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <section className="relative -mx-4 -mt-6 bg-sidebar px-4 pt-4 pb-20 shadow-[0_0_0_100vmax_var(--sidebar)] [clip-path:inset(0_-100vmax)] sm:-mx-6 sm:px-6 lg:-mt-8 lg:pt-6 lg:pb-24">
        <div aria-hidden className="h-4 w-32 animate-pulse rounded bg-white/20 motion-reduce:animate-none" />
        <div aria-hidden className="mt-3 h-8 w-56 animate-pulse rounded-lg bg-white/20 motion-reduce:animate-none" />
      </section>
      <div className="relative -mt-14 flex flex-col gap-6 lg:-mt-16">
        <section className="rounded-2xl bg-surface p-5 shadow-[0_12px_30px_rgb(15_58_61/0.16)] ring-1 ring-line/60 sm:p-6">
          <Bone className="h-4 w-24" />
          <Bone className="mt-4 h-7 w-2/3" />
          <Bone className="mt-3 h-4 w-1/2" />
          <Bone className="mt-5 h-11 w-44 rounded-full" />
        </section>
        <Rows />
      </div>
    </div>
  )
}

/** Admin pages: a title, a row of filters, then a table of rows. */
export function PlainSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6">
      <Bone className="h-8 w-48" />
      <div className="flex flex-wrap gap-3">
        <Bone className="h-11 w-28 rounded-full" />
        <Bone className="h-11 w-28 rounded-full" />
        <Bone className="h-11 w-28 rounded-full" />
      </div>
      <Rows n={5} />
    </div>
  )
}
