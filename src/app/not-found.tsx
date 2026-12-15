import Link from "next/link"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader, primaryButton } from "@/components/site/site-header"
import { Mark } from "@/components/brand/mark"

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-3xl flex-col items-start gap-5 px-5 py-20">
        <Mark className="size-14" />
        <h1 className="text-4xl">We can&apos;t find that page</h1>
        <p className="max-w-[52ch] text-lg">
          The link may be old, or the address may have a typing mistake. You can start again from the home page, or
          log in to see your bookings.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/" className={primaryButton}>
            Go to the home page
          </Link>
          <Link href="/log-in" className="inline-flex min-h-11 items-center underline underline-offset-4">
            Log in
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
