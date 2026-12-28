import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { AboutForm } from "@/components/caregiver/about-form"
import { PhotoUpload } from "@/components/caregiver/photo-upload"
import { getMissing, getMyCaregiver, signedUrl } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "About you | Caregiver application | Loving Keepers" }

export default async function AboutStep() {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const [missing, { data: areas }, photoUrl] = await Promise.all([
    getMissing(),
    // Open areas, and areas recruiting caregivers before they open to families.
    supabase.from("service_areas").select("id, name, active").or("active.eq.true,recruiting.eq.true").order("name"),
    signedUrl("caregiver-photos", caregiver.photo_path),
  ])
  return (
    <WizardShell current="about" missing={missing} intro="Families and coordinators see this when you are suggested for a booking.">
      <Panel>
        <PhotoUpload currentUrl={photoUrl} />
      </Panel>
      <Panel>
        <AboutForm
          areas={(areas ?? []).map((a) => ({ id: a.id, name: a.active ? a.name : `${a.name} (opening soon)` }))}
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
