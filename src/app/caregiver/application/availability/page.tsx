import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { AvailabilityEditor } from "@/components/caregiver/availability-editor"
import { BlockedDates } from "@/components/caregiver/blocked-dates"
import { getMissing, loadAvailability } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "When you can work | Caregiver application | Loving Keepers" }

export default async function AvailabilityStep() {
  const [missing, { slots, blocks }] = await Promise.all([getMissing(), loadAvailability()])
  return (
    <WizardShell current="availability" missing={missing} intro="We only offer you bookings inside these times. You can change them whenever you like.">
      <Panel title="Your usual week">
        <AvailabilityEditor initial={slots} next={stepHref("documents")} />
      </Panel>
      <Panel title="Days off">
        <BlockedDates blocks={blocks} />
      </Panel>
    </WizardShell>
  )
}
