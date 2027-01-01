import type { Metadata } from "next"
import { BackLink, Card, PageTitle } from "@/components/family/page-ui"
import { RecipientForm } from "@/components/family/recipient-form"
import { getAreas, mapEnabled } from "@/lib/family/data"

export const metadata: Metadata = { title: "Add someone who needs care | Loving Keepers" }

export default async function NewRecipient() {
  const areas = await getAreas()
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
            <p>Adding people is not available just now. Please try again in a few minutes.</p>
          ) : (
            <RecipientForm
              id={null}
              areas={areas}
              map={mapEnabled()}
              defaults={{
                name: "",
                ageBand: "" as never,
                address: "",
                areaId: "",
                lat: null,
                lng: null,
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
