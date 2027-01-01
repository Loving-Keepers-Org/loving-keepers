import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader, primaryButton } from "@/components/site/site-header"

const LINKS = [
  { href: "/book", label: "Request care" },
  { href: "/services", label: "Our services" },
  { href: "/faq", label: "Questions" },
  { href: "/contact", label: "Contact us" },
]

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-5 py-20 text-center">
        <p aria-hidden className="text-[7rem] leading-none font-bold tracking-tight text-primary/20 sm:text-[9rem]">
          404
        </p>
        <h1 className="-mt-4 text-4xl">We can&apos;t find that page</h1>
        <p className="max-w-[48ch] text-lg text-muted-foreground">The link may be old, or the address may have a typing mistake.</p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link href="/" className={primaryButton}>
            Go to the home page
          </Link>
          <Link href="/log-in" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Log in
          </Link>
        </div>
        <nav aria-label="Popular pages" className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center gap-1.5 font-bold text-primary underline-offset-4 hover:underline">
              {l.label}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          ))}
        </nav>
      </main>
      <SiteFooter />
    </>
  )
}
