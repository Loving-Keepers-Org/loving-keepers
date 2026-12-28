import Image from "next/image"
import coordination from "@/assets/photos/care-coordination.jpg"
import { CheckList, H2, NonClinicalNotice, PageIntro, Section } from "@/components/site/blocks"
import { PlacementForm } from "@/components/site/placement-form"
import { pageMetadata } from "@/lib/site/metadata"

export const metadata = pageMetadata({
  title: "Custom caregiver placement",
  description:
    "A dedicated caregiver for a long-term, live-in, direct employment or relocation arrangement in Nigeria. Loving Keepers manages sourcing, screening and candidate selection around your family's needs.",
  path: "/custom-placement",
})

const INCLUDES = [
  "Initial discussion and assessment of your family's requirements.",
  "Caregiver sourcing.",
  "Identity, training certificate, qualification and experience checks.",
  "Reference checks where applicable.",
  "Suitability assessment.",
  "Shortlisting suitable candidates, subject to availability.",
  "Coordinating discussions and selection with your family.",
  "Placement coordination, including agreed duties, schedule and start date.",
  "Relocation coordination where required.",
  "Defined post-placement follow-up, with its scope and duration stated in the placement agreement.",
]

const SEPARATE_QUOTES = [
  "Live-in placements.",
  "Long-distance relocation.",
  "Special-needs placements.",
  "Urgent requests.",
  "Specific training or experience requirements.",
  "Requests for multiple caregivers.",
]

export default function CustomPlacementPage() {
  return (
    <>
      <PageIntro
        title="A dedicated caregiver, selected around your family's needs"
        aside={<Image src={coordination} alt="" sizes="(min-width: 1024px) 40vw, 100vw" placeholder="blur" className="aspect-[4/3] w-full rounded-[20px] object-cover" />}
      >
        <p>
          This service is for families who need a dedicated caregiver for a long-term arrangement, a live-in arrangement,
          direct employment or relocation to another location. We manage sourcing, screening and candidate selection based
          on your family&apos;s requirements.
        </p>
        <a href="#enquiry" className="mt-6 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Request a custom placement
        </a>
      </PageIntro>

      <Section>
        <div className="grid gap-12 lg:grid-cols-2 [&>*]:min-w-0">
          <div>
            <H2>What the service includes</H2>
            <CheckList className="mt-6" items={INCLUDES} />
          </div>
          <div className="flex flex-col gap-10">
            <div>
              <H2>Placement fee</H2>
              <p className="mt-4 text-3xl font-bold">From ₦150,000</p>
              <p className="mt-3 text-lg">
                A one-time Loving Keepers recruitment and placement fee. It is not a fixed price for every type of placement.
                It is separate from the caregiver&apos;s salary and any actual relocation or transportation expenses.
              </p>
              <h3 className="mt-6 text-xl">Separate quotations may apply to</h3>
              <CheckList className="mt-3" items={SEPARATE_QUOTES} />
            </div>
            <div>
              <h3 className="text-xl">Family responsibilities</h3>
              <p className="mt-3 text-lg">
                Your family pays the caregiver&apos;s salary separately and must agree the employment terms, duties, working
                hours, accommodation and rest arrangements before the placement begins.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <section id="enquiry" className="scroll-mt-4 bg-mist">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:py-20 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
          <div className="flex flex-col gap-5">
            <H2>Tell us what your family needs</H2>
            <p className="text-lg">
              Submitting this form is an enquiry and does not confirm a placement. Our team will review your requirements
              and contact you about the next steps.
            </p>
            <NonClinicalNotice />
          </div>
          <PlacementForm />
        </div>
      </section>
    </>
  )
}
