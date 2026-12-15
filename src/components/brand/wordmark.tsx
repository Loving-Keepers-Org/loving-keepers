import Link from "next/link"
import { cn } from "cn"
import { Mark } from "./mark"

// Logo lockup: the Held mark beside "Loving Keepers" in Nunito 800.
// Teal text is 4.69:1 on white and 4.47:1 on the page background; at this size and weight it is
// large text, which needs 3:1.
export function Wordmark({
  href = "/",
  tone = "colour",
  className,
}: {
  href?: string
  tone?: "colour" | "white"
  className?: string
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 whitespace-nowrap font-heading text-xl font-extrabold no-underline",
        tone === "white" ? "text-white" : "text-accent",
        className,
      )}
    >
      <Mark tone={tone} className="size-8 shrink-0" />
      Loving Keepers
    </Link>
  )
}
