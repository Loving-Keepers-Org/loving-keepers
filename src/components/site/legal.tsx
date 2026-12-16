import { PageIntro, Section } from "./blocks"

// Terms, privacy and cookie pages: intro, date, a contents list and numbered sections (a real sequence
// people refer to, e.g. "section 5").

export type LegalSection = { id: string; heading: string; body: React.ReactNode }

export const LEGAL_UPDATED = "16 December 2026"

export function LegalPage({ title, intro, sections }: { title: string; intro: React.ReactNode; sections: LegalSection[] }) {
  return (
    <>
      <PageIntro title={title}>
        {intro}
        <p className="text-lg text-muted-foreground">Last updated {LEGAL_UPDATED}.</p>
      </PageIntro>
      <Section>
        <div className="grid gap-12 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="On this page" className="lg:sticky lg:top-6 lg:self-start">
            <h2 className="text-lg">On this page</h2>
            <ol className="mt-2 flex flex-col">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                    {i + 1}. {s.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="flex max-w-[65ch] flex-col gap-10">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-6">
                <h2 id={`${s.id}-h`} className="text-2xl sm:text-3xl">
                  {i + 1}. {s.heading}
                </h2>
                <div className="mt-4 flex flex-col gap-4 [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2">
                  {s.body}
                </div>
              </section>
            ))}
          </div>
        </div>
      </Section>
    </>
  )
}
