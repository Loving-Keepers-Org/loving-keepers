import Link from "next/link"
import { LegalPage, type LegalSection } from "@/components/site/legal"
import { LAST_SEEN_COOKIE, SESSION_INACTIVITY_DAYS } from "@/lib/auth/config"
import { analyticsDomain } from "@/lib/site/analytics"
import { pageMetadata } from "@/lib/site/metadata"

export const metadata = pageMetadata({
  title: "Cookie notice",
  description: "Loving Keepers uses only the cookies needed to sign you in and keep your account safe. No advertising or tracking cookies.",
  path: "/cookies",
})

const COOKIES = [
  { name: "sb-…-auth-token", purpose: "Keeps you signed in. Split into parts ending .0, .1 when it is long.", lasts: "Until you sign out" },
  { name: "sb-…-auth-token-code-verifier", purpose: "Checks a password reset or sign-in link was asked for on this device.", lasts: "Until the link is used" },
  {
    name: LAST_SEEN_COOKIE,
    purpose: `Signs you out after ${SESSION_INACTIVITY_DAYS} days without a visit, so an old session on a shared phone does not stay open.`,
    lasts: "Until you sign out",
  },
]

export default function CookiesPage() {
  const analytics = analyticsDomain()
  const sections: LegalSection[] = [
    {
      id: "essential",
      heading: "The cookies we use",
      body: (
        <>
          <p>
            We use only cookies the site needs to work. They are set when you sign in, are not used for advertising, and are not shared with
            anyone.
          </p>
          <table className="w-full table-fixed text-left text-base">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="w-[34%] py-2 pr-3">
                  Name
                </th>
                <th scope="col" className="py-2 pr-3">
                  What it does
                </th>
                <th scope="col" className="w-[24%] py-2">
                  How long
                </th>
              </tr>
            </thead>
            <tbody>
              {COOKIES.map((c) => (
                <tr key={c.name} className="border-b border-line align-top">
                  <td className="py-2 pr-3 break-all">{c.name}</td>
                  <td className="py-2 pr-3">{c.purpose}</td>
                  <td className="py-2">{c.lasts}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Because these are essential, they are on for everyone who signs in. If you block them in your browser, you cannot sign in.</p>
        </>
      ),
    },
    {
      id: "visits",
      heading: "Counting visits",
      body: analytics ? (
        <p>
          We count page visits with Plausible Analytics, which sets no cookies and does not collect information that identifies you. It tells
          us which pages are read, not who read them.
        </p>
      ) : (
        <p>We do not use analytics or tracking tools.</p>
      ),
    },
    {
      id: "paying",
      heading: "When you pay",
      body: (
        <p>
          Payments happen on Paystack&apos;s secure page, which uses its own cookies to process the payment and prevent fraud. Paystack&apos;s
          cookie policy covers those.
        </p>
      ),
    },
    {
      id: "changes",
      heading: "If this changes",
      body: (
        <p>
          If we ever want to use cookies that are not essential, they will stay off until you agree to them. More about your information is in
          our <Link href="/privacy">privacy notice</Link>.
        </p>
      ),
    },
  ]

  return <LegalPage title="Cookie notice" intro={<p>Only the cookies needed to sign you in and keep your account safe.</p>} sections={sections} />
}
