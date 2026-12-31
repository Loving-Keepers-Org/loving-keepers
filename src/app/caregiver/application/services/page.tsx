import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { ServicesForm } from "@/components/caregiver/services-form"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "Services and travel | Caregiver application | Loving Keepers" }

export default async function ServicesStep() {
  const { caregiver, supabase } = await getMyCaregiver()
  const [missing, { data: services }, { data: mine }] = await Promise.all([
    getMissing(),
    supabase.from("services").select("code, name, description").eq("active", true).eq("is_clinical", false).is("components", null).order("sort_order"),
    supabase.from("caregiver_services").select("service_code, status").eq("caregiver_id", caregiver.id),
  ])
  const status = new Map((mine ?? []).map((s) => [s.service_code, s.status]))
  return (
    <WizardShell current="services" missing={missing}>
      <Panel>
        <ServicesForm
          services={(services ?? []).map((s) => ({ ...s, status: status.get(s.code) }))}
          travelRadiusKm={caregiver.travel_radius_km}
          next={stepHref("availability")}
        />
      </Panel>
    </WizardShell>
  )
}
