import type { Metadata } from "next"
import Link from "next/link"
import { Panel } from "@/components/caregiver/wizard-shell"
import { RecipientForm } from "@/components/family/recipient-form"
import { getActiveAreas } from "@/lib/family/data"

export const metadata: Metadata = { title: "Add someone who needs care | Loving Keepers" }

export default async function NewRecipient() {
  const areas = await getActiveAreas()
  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">Add someone who needs care</h1>
      <p className="mt-3 text-muted-foreground">
        These details help a coordinator choose the right caregiver. After this, you record their consent.
      </p>
      <div className="mt-8">
        <Panel>
          {areas.length === 0 ? (
            <p>We are not taking bookings in any area yet. Please check back soon.</p>
          ) : (
            <RecipientForm
              id={null}
              areas={areas}
              defaults={{
                name: "",
                ageBand: "" as never,
                address: "",
                areaId: "",
                healthNotes: "",
                mobilityNotes: "",
                routines: "",
                languages: [],
                emergencyContactName: "",
                emergencyContactPhone: "",
              }}
            />
          )}
        </Panel>
      </div>
    </>
  )
}
