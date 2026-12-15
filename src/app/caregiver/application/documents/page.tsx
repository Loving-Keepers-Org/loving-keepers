import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { DocumentList, DocumentUploader } from "@/components/caregiver/documents"
import { References } from "@/components/caregiver/references"
import { ConsentAndContinue } from "@/components/caregiver/consent-and-continue"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

export const metadata: Metadata = { title: "Documents and references | Caregiver application | Loving Keepers" }

export default async function DocumentsStep() {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const [missing, { data: docs }, { data: references }, { data: consent }] = await Promise.all([
    getMissing(),
    supabase.from("caregiver_documents").select("id, type, status, review_note, created_at").eq("caregiver_id", caregiver.id).order("created_at"),
    supabase.from("caregiver_references").select("id, name, phone, relationship").eq("caregiver_id", caregiver.id).order("created_at"),
    supabase
      .from("consents")
      .select("id")
      .eq("profile_id", session.profile.id)
      .eq("subject", "background_checks")
      .is("withdrawn_at", null)
      .maybeSingle(),
  ])
  return (
    <WizardShell
      current="documents"
      missing={missing}
      intro="Files are kept private. Only Loving Keepers coordinators can open them. PDF, JPG or PNG, up to 10 MB each."
    >
      <Panel title="Documents">
        <div className="flex flex-col gap-6">
          <DocumentUploader type="id" hint="Required. NIN slip, national ID card, international passport, driver's licence or voter's card." />
          <DocumentUploader type="certificate" hint="Optional. Caregiving, first aid, childcare or similar certificates." />
          <DocumentUploader type="police_certificate" hint="Optional. A police character certificate, if you have one." />
          <div>
            <h3 className="mb-2 font-bold">Uploaded</h3>
            <DocumentList docs={docs ?? []} />
          </div>
        </div>
      </Panel>
      <Panel title="Two references">
        <p className="mb-4 text-muted-foreground">
          People who know your work and agree to a short call from a coordinator. Not family members.
        </p>
        <References references={references ?? []} />
      </Panel>
      <Panel title="Background checks">
        <ConsentAndContinue alreadyGiven={Boolean(consent)} next={stepHref("review")} />
      </Panel>
    </WizardShell>
  )
}
