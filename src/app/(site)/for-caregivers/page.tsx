import Link from "next/link"
import { CallToAction, CheckList, H2, PageIntro, QuestionList, Section } from "@/components/site/blocks"
import { BECOME_CAREGIVER_HREF } from "@/components/site/links"
import { primaryButton } from "@/components/site/site-header"
import { caregiverQuestions } from "@/content/faq"
import { getPublicRates } from "@/lib/public/rates"
import { pageMetadata } from "@/lib/site/metadata"

export const revalidate = 600

export const metadata = pageMetadata({
  title: "Work as a caregiver in Nigeria",
  description:
    "Find care work with families in Nigeria. Choose your services, areas and hours, see the pay before you accept, and get paid to your bank account after each visit.",
  path: "/for-caregivers",
})

const APPLY_STEPS = [
  { title: "Apply online", body: "Tell us about yourself, choose your services and hours, upload your ID and add two references. It saves as you go." },
  { title: "Checks", body: "We check your ID and address and call your references." },
  { title: "Interview and practical assessment", body: "Meet a coordinator and show how you care." },
  { title: "Approval", body: "Each service you offer is approved on its own. Then you accept the provider agreement and add your bank account." },
  { title: "Your first offer", body: "Offers come to your phone. You see the details and pay, and accept or decline." },
]

export default async function ForCaregiversPage() {
  const rates = await getPublicRates()

  return (
    <>
      <PageIntro
        title="Work as a Loving Keepers caregiver"
        aside={
          <div className="rounded-xl bg-surface p-6 sm:p-8">
            <h2 className="text-2xl">What you need to apply</h2>
            <CheckList
              className="mt-5"
              items={[
                "You are 18 or older",
                "A government ID",
                "Two people who can give you a reference",
                "A smartphone, to check in and out of visits",
                "A bank account in your own name",
              ]}
            />
            <Link href={BECOME_CAREGIVER_HREF} className={`${primaryButton} mt-6`}>
              Join the waitlist
            </Link>
          </div>
        }
      >
        <p>
          Find care work with families near you. Choose the services you offer, the areas you travel to and the hours
          you are free. We find the families, handle payment and support you on every booking.
        </p>
        <p className="text-muted-foreground">Applying and the checks are free.</p>
      </PageIntro>

      <Section id="pay">
        <H2>How you are paid</H2>
        <p className="mt-4 max-w-[60ch] text-lg">
          Every offer shows what you will be paid for that booking, so you decide with the amount in front of you. You
          are paid to your own bank account
          {rates ? ` ${rates.payoutDelayHours} hours` : ""} after you check out, as long as the family hasn&apos;t
          reported a problem.
        </p>
        <p className="mt-4 max-w-[65ch] text-muted-foreground">
          The family pays a separate fee on top, which doesn&apos;t come out of your pay.
        </p>
      </Section>

      <Section id="how-it-works" className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <H2>How you work with us</H2>
            <CheckList
              className="mt-6 text-lg"
              items={[
                "You are an independent provider, not an employee",
                "You choose your services, the areas you travel to and the hours you are free",
                "Before accepting an offer you see the area, duties, hours, your pay, transport, cancellation terms and the coordinator's contact",
                "You check in and out of each visit in the app",
                "A coordinator is there to help on every booking, and the emergency button alerts them at once",
                "If a family cancels late, you receive part of the service price for keeping the time free",
              ]}
            />
          </div>
          <div>
            <H2>From application to first booking</H2>
            <ol className="mt-6 flex flex-col gap-6">
              {APPLY_STEPS.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-3">
                  <span aria-hidden className="font-heading text-3xl leading-none font-extrabold text-muted-foreground">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-xl">
                      <span className="sr-only">Step {i + 1}: </span>
                      {s.title}
                    </h3>
                    <p className="mt-1 text-lg text-muted-foreground">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      <Section id="questions">
        <H2>Questions caregivers ask</H2>
        <div className="mt-8">
          <QuestionList items={caregiverQuestions(rates)} />
        </div>
      </Section>

      <CallToAction
        title="Be one of our first caregivers"
        body="Join the waitlist and we'll invite you to apply when we open in your area. It takes two minutes."
        href={BECOME_CAREGIVER_HREF}
        label="Join the waitlist"
      />
    </>
  )
}
