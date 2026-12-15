import Link from "next/link"

// Text wordmark until the "Held" logo files arrive.
export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-heading text-xl font-extrabold text-foreground no-underline"
    >
      Loving Keepers
    </Link>
  )
}
