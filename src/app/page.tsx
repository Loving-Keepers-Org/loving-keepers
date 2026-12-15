import Link from "next/link"

// Holding page until the public site is built (build step 12).
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[60ch] flex-col justify-center gap-4 px-5 py-16">
      <h1 className="text-4xl">Loving Keepers: trusted caregivers for your family</h1>
      <p className="text-muted-foreground">We are getting ready to open in Lagos on 30 December 2026.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href="/sign-up"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-accent-hover"
        >
          Create an account
        </Link>
        <Link
          href="/sign-up?as=caregiver"
          className="inline-flex min-h-11 items-center rounded-md border border-input bg-surface px-5 font-bold hover:bg-mist"
        >
          Become a caregiver
        </Link>
        <Link href="/log-in" className="inline-flex min-h-11 items-center px-2 underline underline-offset-4">
          Log in
        </Link>
      </div>
    </main>
  )
}
