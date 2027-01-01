import type { Metadata } from "next"
import { Band, Lift } from "@/components/portal/band"
import { CalendarDays, CalendarOff } from "lucide-react"
import { AvailabilityEditor } from "@/components/caregiver/availability-editor"
import { BlockedDates } from "@/components/caregiver/blocked-dates"
import { Card } from "@/components/family/page-ui"
import { loadAvailability } from "@/lib/caregiver/data"

export const metadata: Metadata = { title: "My week | Loving Keepers" }

export default async function AvailabilityPage() {
  const { slots, blocks } = await loadAvailability()
  return (
    <>
      <Band title="My week">
        <p className="mt-1 max-w-xl text-white/75">We only offer you bookings inside your working times, and never on your days off.</p>
      </Band>
      <Lift>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Card title="Working times" icon={CalendarDays}>
            <AvailabilityEditor initial={slots} />
          </Card>
          <Card title="Days off" icon={CalendarOff} className="lg:sticky lg:top-24">
            <BlockedDates blocks={blocks} />
          </Card>
        </div>
      </Lift>
    </>
  )
}
