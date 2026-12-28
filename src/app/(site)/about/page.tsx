import { Mark } from "@/components/brand/mark"
import { CallToAction, CheckList, H2, PageIntro, Section } from "@/components/site/blocks"
import { BECOME_CAREGIVER_HREF } from "@/components/site/links"
import { pageMetadata } from "@/lib/site/metadata"

export const metadata = pageMetadata({
  title: "About us",
  description:
    "Loving Keepers is a professional caregiver sourcing, screening, matching and care-support service helping families in Nigeria find suitable, trained and dependable caregivers.",
  path: "/about",
})

const DIFFERENCE = [
  "Caregiver sourcing",
  "Identity checks",
  "Review and, where possible, verification of relevant training certificates and qualifications",
  "Experience and reference checks",
  "Assessment of each caregiver's suitability for the specific assignment",
  "Matching to the actual needs of the person receiving care",
  "Booking administration and coordination",
  "Customer communication and service follow-up",
]

const VALUES = [
  { title: "Trust", body: "We take the responsibility of caring for people seriously." },
  { title: "Professionalism", body: "We expect caregivers to bring the right attitude, knowledge and conduct." },
  { title: "Compassion", body: "Every person receiving care deserves patience, dignity and respect." },
  { title: "Accountability", body: "We encourage communication, feedback and responsibility from everyone involved." },
  { title: "Quality", body: "We put suitability, training and competence before simply filling care requests." },
]

export default function AboutPage() {
  return (
    <>
      <PageIntro title="About Loving Keepers">
        <p>
          Loving Keepers is a professional caregiver sourcing, screening, matching and care-support service. We help
          individuals and families find suitable, trained and dependable caregivers.
        </p>
      </PageIntro>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Why it matters</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              Finding someone to care for a child, an older parent, a family member with additional needs or someone
              recovering from illness is a serious decision.
            </p>
            <p>
              Families need more than someone who happens to be available. They need someone with the right experience,
              relevant training, patience and ability to give the care required. That is why we put so much weight on
              screening, qualification checks, certificate verification and suitability matching.
            </p>
            <p>Our goal is to make dependable care easier to find, while keeping proper standards throughout.</p>
          </div>
        </div>
      </Section>

      <Section className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <Mark className="size-14" />
            <H2 className="mt-6">What makes us different</H2>
            <p className="mt-4 max-w-[40ch] text-lg text-muted-foreground">
              It isn&apos;t simply that we have caregivers available. We take selecting and matching them seriously.
            </p>
          </div>
          <div className="flex flex-col gap-6 text-lg">
            <CheckList items={DIFFERENCE} />
            <p className="text-muted-foreground">Screening reduces risk but cannot remove it completely.</p>
          </div>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <H2>Our mission</H2>
            <p className="mt-4 text-lg">
              To make quality care more accessible by connecting families with trained, verified and suitable caregivers
              who give dependable support with professionalism, compassion and respect.
            </p>
          </div>
          <div>
            <H2>Our vision</H2>
            <p className="mt-4 text-lg">
              To become a trusted care service in Nigeria, known for the quality of our caregivers, our screening standards
              and the confidence we give families.
            </p>
          </div>
        </div>
      </Section>

      <Section className="bg-surface">
        <H2>Our values</H2>
        <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          {VALUES.map((v) => (
            <li key={v.title}>
              <h3 className="text-xl">{v.title}</h3>
              <p className="mt-2 text-muted-foreground">{v.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Where we are</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              We open in selected areas of Nigeria on 30 December 2026.
            </p>
            <p className="text-muted-foreground">
              You can arrange care from anywhere in the world. We confirm whether we can arrange care in your area when you
              book.
            </p>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Let's find the right care for someone you love"
        body="Tell us what support you need, or join our caregiver network."
        label="Find a caregiver"
        secondary={{ href: BECOME_CAREGIVER_HREF, label: "Join our caregiver network" }}
      />
    </>
  )
}
