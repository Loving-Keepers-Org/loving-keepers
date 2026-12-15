import type { Metadata } from "next"
import { Mark } from "@/components/brand/mark"
import { CallToAction, CheckList, H2, PageIntro, Section } from "@/components/site/blocks"
import { BECOME_CAREGIVER_HREF } from "@/components/site/links"

export const metadata: Metadata = {
  title: "About us | Loving Keepers",
  description:
    "Loving Keepers connects families in Nigeria and abroad with vetted, independent caregivers in Lagos, with a coordinator confirming every match.",
  alternates: { canonical: "/about" },
}

export default function AboutPage() {
  return (
    <>
      <PageIntro title="Care you can see, from people you can trust">
        <p>
          Loving Keepers connects families with vetted, independent caregivers in Lagos, for children, older parents and
          loved ones with extra needs.
        </p>
      </PageIntro>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Why we started</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              Finding someone to care for a parent or a child usually means asking around and hoping for the best. It is
              harder still when you live in another country and your mum is at home in Lagos.
            </p>
            <p>
              We want a worried daughter in London to be able to see who will care for her mum, what it costs and how to
              book, on her phone, in two minutes.
            </p>
          </div>
        </div>
      </Section>

      <Section className="bg-surface">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <Mark className="size-14" />
            <H2 className="mt-6">Our promise</H2>
          </div>
          <div className="flex flex-col gap-6 text-lg">
            <p className="font-heading text-2xl font-extrabold">
              Families feel safe making a booking, and caregivers feel confident accepting one.
            </p>
            <CheckList
              items={[
                "Every caregiver is checked before their first booking, and each service is approved on its own",
                "A coordinator confirms every match. The app helps, but a person decides",
                "Prices are shown in full before you pay",
                "Caregivers see the pay and the details before they accept, and are paid after each visit",
                "We are clear about what we do: everyday care, not nursing or medical care",
              ]}
            />
          </div>
        </div>
      </Section>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <H2>Where we are</H2>
          <div className="flex flex-col gap-4 text-lg">
            <p>
              We open in Lagos on 30 December 2026, starting with a few neighbourhoods so we can get every booking right
              before we grow.
            </p>
            <p className="text-muted-foreground">
              Families can book from anywhere in the world for someone in the areas we serve.
            </p>
          </div>
        </div>
      </Section>

      <CallToAction
        title="Book care, or join us as a caregiver"
        body="Families and caregivers start the same way: create an account."
        secondary={{ href: BECOME_CAREGIVER_HREF, label: "Become a caregiver" }}
      />
    </>
  )
}
