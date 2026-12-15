import Link from "next/link"
import { Wordmark } from "@/components/brand/wordmark"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF, NAV } from "./links"

const footLink = "inline-flex min-h-11 items-center underline-offset-4 hover:underline"

export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Wordmark />
          <p className="max-w-[40ch] text-muted-foreground">
            Trusted caregivers for your family in Lagos, booked by the hour, shift, week or month.
          </p>
        </div>
        <nav aria-label="Families">
          <h2 className="text-lg">Families</h2>
          <ul className="mt-2">
            {NAV.slice(0, 3).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={footLink}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href={BOOK_CARE_HREF} className={footLink}>
                Book care
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Caregivers and accounts">
          <h2 className="text-lg">Caregivers</h2>
          <ul className="mt-2">
            <li>
              <Link href={NAV[3].href} className={footLink}>
                Working with us
              </Link>
            </li>
            <li>
              <Link href={BECOME_CAREGIVER_HREF} className={footLink}>
                Apply to be a caregiver
              </Link>
            </li>
            <li>
              <Link href="/log-in" className={footLink}>
                Log in
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-5 pb-8 text-base text-muted-foreground">
        <p>© {year} Loving Keepers. Lagos, Nigeria. Caregivers are independent, vetted providers.</p>
      </div>
    </footer>
  )
}
