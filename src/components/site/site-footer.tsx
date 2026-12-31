import Link from "next/link"
import { Mail, MessageCircle, Phone } from "lucide-react"
import { Wordmark } from "@/components/brand/wordmark"
import { COMPANY } from "@/content/company"
import { BECOME_CAREGIVER_HREF, BOOK_CARE_HREF, CAREGIVER_LOGIN_HREF, LEGAL, MORE, NAV } from "./links"

// Ink background. Contrast: white 10.29:1, mist links 9.09:1, line-grey small print 7.90:1; white focus ring.
const footLink = "inline-flex min-h-11 items-center text-mist underline-offset-4 hover:text-white hover:underline"

const SOCIAL_LABEL = { instagram: "Instagram", facebook: "Facebook", x: "X", linkedin: "LinkedIn", tiktok: "TikTok" } as const

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="text-lg text-white">{title}</h2>
      <ul className="mt-2">{children}</ul>
    </nav>
  )
}

export function SiteFooter() {
  const year = new Date().getFullYear()
  const socials = Object.entries(COMPANY.social).filter(([, url]) => url) as [keyof typeof SOCIAL_LABEL, string][]
  const hasContact = COMPANY.phone || COMPANY.whatsapp || COMPANY.email

  return (
    <footer className="bg-foreground text-mist [&_:focus-visible]:outline-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-14 pb-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Wordmark tone="white" />
          <p className="max-w-[38ch]">
            Care you can trust. People who truly care. We source, screen and match caregivers for families in
            Nigeria.
          </p>
          {socials.length > 0 && (
            <ul className="flex flex-wrap gap-x-4">
              {socials.map(([key, url]) => (
                <li key={key}>
                  <a href={url} className={footLink} rel="noopener noreferrer" target="_blank">
                    {SOCIAL_LABEL[key]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Column title="Families">
          {NAV.filter((l) => !["/for-caregivers", "/contact"].includes(l.href)).map((l) => (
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
          <li>
            <Link href="/build-your-care" className={footLink}>
              Build your care
            </Link>
          </li>
        </Column>

        <Column title="Caregivers">
          <li>
            <Link href="/for-caregivers" className={footLink}>
              Join our caregiver network
            </Link>
          </li>
          <li>
            <Link href={BECOME_CAREGIVER_HREF} className={footLink}>
              Join the caregiver waitlist
            </Link>
          </li>
          <li>
            <Link href={CAREGIVER_LOGIN_HREF} className={footLink}>
              Caregiver log in
            </Link>
          </li>
        </Column>

        <Column title="Help">
          {MORE.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={footLink}>
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/contact" className={footLink}>
              Contact us
            </Link>
          </li>
          <li>
            <Link href="/log-in" className={footLink}>
              Log in
            </Link>
          </li>
          {hasContact && (
            <>
              {COMPANY.phone && (
                <li>
                  <a href={`tel:${COMPANY.phone}`} className={`${footLink} gap-2`}>
                    <Phone aria-hidden className="size-4" />
                    {COMPANY.phone}
                  </a>
                </li>
              )}
              {COMPANY.whatsapp && (
                <li>
                  <a
                    href={`https://wa.me/${COMPANY.whatsapp.replace(/\D/g, "")}`}
                    className={`${footLink} gap-2`}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <MessageCircle aria-hidden className="size-4" />
                    WhatsApp us
                  </a>
                </li>
              )}
              {COMPANY.email && (
                <li>
                  <a href={`mailto:${COMPANY.email}`} className={`${footLink} gap-2`}>
                    <Mail aria-hidden className="size-4" />
                    {COMPANY.email}
                  </a>
                </li>
              )}
            </>
          )}
        </Column>
      </div>

      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 pt-6 pb-10 text-base text-line">
        <p className="text-mist">
          Payments by Paystack: Visa, Mastercard and Verve cards, and bank transfer.
        </p>
        <p>
          © {year} {COMPANY.legalName}
          {COMPANY.cacNumber && `, ${COMPANY.cacNumber}`}. {COMPANY.registeredAddress ?? "Nigeria"}.
        </p>
        <p>Caregivers are independent, vetted providers. We do not offer nursing or medical care.</p>
        <ul className="flex flex-wrap gap-x-5">
          {LEGAL.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={footLink}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  )
}
