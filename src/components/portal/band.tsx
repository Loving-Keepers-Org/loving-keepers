import Link from "next/link"
import { cn } from "cn"

// The dark teal band at the top of each main page, running on from the header. Whatever follows a
// Band inside <Lift> overlaps its lower edge, like a card laid on top of it.

export function Band({ eyebrow, title, children, className }: { eyebrow?: React.ReactNode; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        "relative -mx-4 -mt-6 bg-sidebar px-4 pt-4 pb-20 text-white shadow-[0_0_0_100vmax_var(--sidebar)] [clip-path:inset(0_-100vmax)] sm:-mx-6 sm:px-6 lg:-mt-8 lg:pt-6 lg:pb-24",
        className,
      )}
    >
      {eyebrow && <p className="text-base text-white/70">{eyebrow}</p>}
      <h1 className="text-3xl text-white">{title}</h1>
      {children}
    </section>
  )
}

/** Pulls what follows up over the band's lower edge. */
export function Lift({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("relative -mt-14 flex flex-col gap-6 lg:-mt-16", className)}>{children}</div>
}

/** The white card that sits on the band: what matters most right now. */
export function FloatCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl bg-surface p-5 shadow-[0_12px_30px_rgb(15_58_61/0.16)] ring-1 ring-line/60 sm:p-6", className)}>{children}</section>
}

/** A row of round shortcut buttons under the floating card. */
export function Shortcuts({ items }: { items: { href: string; label: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; badge?: number }[] }) {
  return (
    <ul className="grid grid-cols-4 gap-2 sm:flex sm:gap-6">
      {items.map((a) => (
        <li key={a.href}>
          <Link href={a.href} className="group flex flex-col items-center gap-1.5 text-center text-sm font-bold sm:text-base">
            <span className="relative inline-flex size-14 items-center justify-center rounded-2xl bg-tint-sky transition-colors group-hover:bg-sidebar group-hover:text-white">
              <a.icon aria-hidden className="size-6" />
              {!!a.badge && <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 text-white">{a.badge}</span>}
            </span>
            {a.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}
