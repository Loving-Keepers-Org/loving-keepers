import Link from "next/link"
import { Menu } from "lucide-react"
import { Wordmark } from "@/components/brand/wordmark"
import { BOOK_CARE_HREF, NAV } from "./links"

const navLink =
  "inline-flex min-h-11 items-center rounded-sm px-2 text-foreground underline-offset-4 transition-colors duration-150 hover:text-accent-hover hover:underline"
export const primaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border-2 border-accent bg-surface px-5 font-bold text-accent transition-[background-color,transform] duration-150 hover:bg-mist active:translate-y-px"

// Server-rendered; the phone menu is a native <details>, so it works without JavaScript.
export function SiteHeader() {
  return (
    <header className="bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
        <Wordmark />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-4">
            {NAV.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={navLink}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/log-in" className={`${navLink} max-sm:hidden`}>
            Log in
          </Link>
          <Link href={BOOK_CARE_HREF} className={`${primaryButton} max-sm:hidden`}>
            Book care
          </Link>
          <details className="group relative lg:hidden">
            <summary
              className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md hover:bg-mist [&::-webkit-details-marker]:hidden"
              aria-label="Menu"
            >
              <Menu aria-hidden className="size-6" />
            </summary>
            <nav
              aria-label="Main"
              className="absolute right-0 z-20 mt-2 w-64 rounded-md bg-surface p-2 shadow-[0_2px_8px_rgb(41_68_81/0.12)] ring-1 ring-border"
            >
              <ul className="flex flex-col">
                {NAV.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={`${navLink} w-full`}>
                      {l.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/log-in" className={`${navLink} w-full`}>
                    Log in
                  </Link>
                </li>
                <li className="mt-2 sm:hidden">
                  <Link href={BOOK_CARE_HREF} className={`${primaryButton} w-full`}>
                    Book care
                  </Link>
                </li>
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  )
}
