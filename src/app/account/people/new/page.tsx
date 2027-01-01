import type { Metadata } from "next"
import { BackLink, Card, PageTitle } from "@/components/family/page-ui"
import { RecipientForm } from "@/components/family/recipient-form"
import { getActiveAreas } from "@/lib/family/data"

export const metadata: Metadata = { title: "Add someone who needs care | Loving Keepers" }

export default async function NewRecipient() {
  const areas = await getActiveAreas()
  return (
    <>
      <BackLink href="/account/people">People</BackLink>
      <PageTitle title="Add someone who needs care" />
      <p className="mt-2 max-w-prose text-muted-foreground">
        These details help our team choose the right caregiver. After this, you record their consent.
      </p>
      <div className="mt-6 max-w-3xl">
        <Card>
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
        </Card>
      </div>
    </>
  )
}
