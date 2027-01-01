"use client"

import { useEffect } from "react"
import Link from "next/link"

// When a page breaks: same look as the 404 page, with a way to try again. The error is logged for us;
// the person sees no technical details.
const primaryButton =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px"

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-5 py-20 text-center">
      <p aria-hidden className="text-[5rem] leading-none font-bold tracking-tight text-primary/20 sm:text-[7rem]">
        Oops
      </p>
      <h1 className="-mt-2 text-4xl">Something went wrong</h1>
      <p className="max-w-[48ch] text-lg text-muted-foreground">
        This page did not load properly. Try again, and if it keeps happening, contact us and we will sort it out.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        <button type="button" onClick={reset} className={primaryButton}>
          Try again
        </button>
        <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Go to the home page
        </Link>
        <Link href="/contact" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Contact us
        </Link>
      </div>
      {error.digest && <p className="text-sm text-muted-foreground">Reference: {error.digest}</p>}
    </main>
  )
}
