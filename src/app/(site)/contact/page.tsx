import { Mail, MessageCircle, Phone } from "lucide-react"
import { PageIntro, Section } from "@/components/site/blocks"
import { ContactForm } from "@/components/site/contact-form"
import { COMPANY } from "@/content/company"
import { pageMetadata } from "@/lib/site/metadata"
import { CONTACT_REASONS, type ContactReason } from "@/lib/validation/contact"

export const metadata = pageMetadata({
  title: "Contact us",
  description: "Contact Loving Keepers about finding a caregiver, hospital support, custom placement, pricing, Family Care Circle or joining our caregiver network.",
  path: "/contact",
})

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const asked = (await searchParams).reason
  const initialReason = asked && asked in CONTACT_REASONS ? (asked as ContactReason) : undefined
  const whatsapp = COMPANY.whatsapp?.replace(/\D/g, "")

  return (
    <>
      <PageIntro title="We are here to help you find the right care">
        <p>
          Looking for a caregiver for a loved one, need help understanding our services, or want to join our caregiver
          network? We would be happy to hear from you.
        </p>
      </PageIntro>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
          <div className="flex flex-col gap-6">
            <h2 className="text-2xl">Tell us how we can help</h2>
            <p className="text-lg text-muted-foreground">
              Send us a message and our team will reply by email. You can also use the help chat at the bottom of any page.
            </p>
            <ul className="flex flex-col gap-3 text-lg">
              {COMPANY.email && (
                <li>
                  <a href={`mailto:${COMPANY.email}`} className="inline-flex min-h-11 items-center gap-3 font-bold underline underline-offset-4">
                    <Mail aria-hidden className="size-5" />
                    {COMPANY.email}
                  </a>
                </li>
              )}
              {COMPANY.phone && (
                <li>
                  <a href={`tel:${COMPANY.phone}`} className="inline-flex min-h-11 items-center gap-3 font-bold underline underline-offset-4">
                    <Phone aria-hidden className="size-5" />
                    {COMPANY.phone}
                  </a>
                </li>
              )}
              {whatsapp && (
                <li>
                  <a href={`https://wa.me/${whatsapp}`} className="inline-flex min-h-11 items-center gap-3 font-bold underline underline-offset-4" rel="noopener noreferrer" target="_blank">
                    <MessageCircle aria-hidden className="size-5" />
                    WhatsApp us
                  </a>
                </li>
              )}
            </ul>
            <p className="text-muted-foreground">
              Looking for care? A care request tells us everything we need, so we can review it properly.{" "}
              <a href="/book" className="font-bold text-foreground underline underline-offset-4">
                Submit a care request
              </a>
              .
            </p>
          </div>
          <ContactForm initialReason={initialReason} />
        </div>
      </Section>
    </>
  )
}
