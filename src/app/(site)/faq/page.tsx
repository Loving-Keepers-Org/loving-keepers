import type { Metadata } from "next"
import { CallToAction, H2, MoreLink, PageIntro, QuestionList, Section } from "@/components/site/blocks"
import { caregiverQuestions, faqGroups } from "@/content/faq"
import { getPublicRates } from "@/lib/public/rates"

export const revalidate = 600

export const metadata: Metadata = {
  title: "Questions | Loving Keepers",
  description:
    "Answers about booking caregivers in Lagos: prices and fees, cancelling, payments, safety checks, privacy, booking from abroad and working as a caregiver.",
  alternates: { canonical: "/faq" },
}

const slug = (t: string) => t.toLowerCase().replace(/[^a-z]+/g, "-")

export default async function FaqPage() {
  const rates = await getPublicRates()
  const groups = [...faqGroups(rates), { title: "Working as a caregiver", items: caregiverQuestions(rates) }]

  return (
    <>
      <PageIntro title="Questions">
        <p>Straight answers about booking care, prices, safety and working with us.</p>
      </PageIntro>
      <Section>
        <nav aria-label="Topics" className="mb-12">
          <ul className="flex flex-wrap gap-x-6">
            {groups.map((g) => (
              <li key={g.title}>
                <MoreLink href={`#${slug(g.title)}`}>{g.title}</MoreLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-16">
          {groups.map((g) => (
            <section key={g.title} id={slug(g.title)} className="scroll-mt-4">
              <H2 className="mb-6 lg:text-4xl">{g.title}</H2>
              <QuestionList items={g.items} />
            </section>
          ))}
        </div>
      </Section>
      <CallToAction
        title="Still have a question?"
        body="Create an account and a coordinator can help with your request, or read how booking works."
        secondary={{ href: "/how-it-works", label: "How booking works" }}
      />
    </>
  )
}
