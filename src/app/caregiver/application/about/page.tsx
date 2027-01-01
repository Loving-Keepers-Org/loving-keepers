import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { AboutForm } from "@/components/caregiver/about-form"
import { PhotoUpload } from "@/components/caregiver/photo-upload"
import { getAreas } from "@/lib/areas"
import { getMissing, getMyCaregiver, signedUrl } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "About you | Caregiver application | Loving Keepers" }

export default async function AboutStep() {
  const { session, caregiver } = await getMyCaregiver()
  // Caregivers can live in any LGA: theirs opens to families once enough caregivers there are approved.
  const [missing, areas, photoUrl] = await Promise.all([getMissing(), getAreas(), signedUrl("caregiver-photos", caregiver.photo_path)])
  return (
    <WizardShell current="about" missing={missing} intro="Families and our team see this when you are suggested for a booking.">
      <Panel>
        <PhotoUpload currentUrl={photoUrl} />
      </Panel>
      <Panel>
        <AboutForm
          areas={areas}
          next={stepHref("services")}
          defaults={{
            fullName: session.profile.full_name,
            dateOfBirth: caregiver.date_of_birth ?? "",
            homeAreaId: caregiver.home_area_id ?? "",
            languages: caregiver.languages,
            yearsExperience: caregiver.years_experience ?? "",
            ageGroups: caregiver.age_groups,
            bio: caregiver.bio,
          }}
        />
      </Panel>
    </WizardShell>
  )
}
