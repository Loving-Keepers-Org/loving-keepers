import type { Metadata } from "next"
import { Panel } from "@/components/caregiver/wizard-shell"
import { AvailabilityEditor } from "@/components/caregiver/availability-editor"
import { BlockedDates } from "@/components/caregiver/blocked-dates"
import { loadAvailability } from "@/lib/caregiver/data"

export const metadata: Metadata = { title: "Working times and days off | Loving Keepers" }

export default async function AvailabilityPage() {
  const { slots, blocks } = await loadAvailability()
  return (
    <>
      <h1 className="text-3xl">Working times and days off</h1>
      <p className="mt-3 text-muted-foreground">We only offer you bookings inside these times.</p>
      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Your usual week">
          <AvailabilityEditor initial={slots} />
        </Panel>
        <Panel title="Days off">
          <BlockedDates blocks={blocks} />
        </Panel>
      </div>
    </>
  )
}
