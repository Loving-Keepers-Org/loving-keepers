import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { SubmitApplication } from "@/components/caregiver/submit-application"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { MISSING_LABEL, STEPS, stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "Check and send | Caregiver application | Loving Keepers" }

export default async function ReviewStep() {
  const { caregiver } = await getMyCaregiver()
  if (caregiver.application_submitted_at) redirect("/caregiver")
  const missing = await getMissing()

  return (
    <WizardShell current="review" missing={missing}>
      <Panel>
        {missing.length ? (
          <>
            <h2 className="text-xl">Still to do</h2>
            <ul className="mt-3 flex flex-col gap-1">
              {missing.map((m) => {
                const step = STEPS.find((s) => (s.needs as readonly string[]).includes(m))!
                return (
                  <li key={m}>
                    <Link href={stepHref(step.slug)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                      {MISSING_LABEL[m] ?? m}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <>
            <h2 className="text-xl">Everything is ready</h2>
            <p className="mt-2 text-muted-foreground">
              A coordinator will check your ID, address and references, then contact you to arrange an interview and a
              practical assessment. You can still update your working times and add documents after sending.
            </p>
          </>
        )}
        <div className="mt-6">
          <SubmitApplication disabled={missing.length > 0} />
        </div>
      </Panel>
    </WizardShell>
  )
}
