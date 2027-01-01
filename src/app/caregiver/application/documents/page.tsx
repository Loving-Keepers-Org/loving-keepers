import type { Metadata } from "next"
import { WizardShell, Panel } from "@/components/caregiver/wizard-shell"
import { DocumentList, DocumentUploader } from "@/components/caregiver/documents"
import { References } from "@/components/caregiver/references"
import { ConsentAndContinue } from "@/components/caregiver/consent-and-continue"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { stepHref } from "@/lib/caregiver/steps"

// Each uploader lists its own files; anything else uploaded (from before) is listed at the end.
const SHOWN = new Set(["id", "caregiver_certificate", "bls_certificate", "certificate", "police_certificate"])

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
      intro="Files are kept private. Only the Loving Keepers team can open them. PDF, JPG or PNG, up to 10 MB each."
    >
      <Panel title="Documents">
        <div className="flex flex-col gap-6">
          <DocumentUploader docs={docs ?? []} type="id" hint="Required. NIN slip, national ID card, international passport, driver's licence or voter's card." />
          <DocumentUploader docs={docs ?? []} type="caregiver_certificate" hint="Required. A certificate from a caregiving course or training programme." />
          <DocumentUploader
            docs={docs ?? []}
            type="bls_certificate"
            hint="Required. A current Basic Life Support (BLS) or CPR certificate. If you don't have one yet, take a BLS course before you apply."
          />
          <DocumentUploader docs={docs ?? []} type="certificate" hint="Optional. Any other training, such as childcare, first aid or special-needs support." />
          <DocumentUploader
            docs={docs ?? []}
            type="police_certificate"
            hint="Optional, but recommended. Caregivers with a police character certificate have a higher chance of being hired."
          />
          <div className="rounded-xl border bg-muted/40 p-4 text-base">
            <p className="font-bold">Don&apos;t have a police character certificate yet?</p>
            <p className="mt-1 text-muted-foreground">
              Apply online on the Nigeria Police Force&apos;s official portal (POSSAP). Choose &ldquo;Request a Service&rdquo;, then &ldquo;Individual&rdquo;, then
              &ldquo;Police Character Certificate&rdquo;. You pay on the portal, then visit a police command for fingerprints and a photo. Only pay on the official
              portal, never through an agent. You can carry on with your application and upload the certificate later.
            </p>
            <a
              href="https://possap.gov.ng"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block font-bold text-primary underline underline-offset-4"
            >
              Apply for a police character certificate (opens possap.gov.ng)
            </a>
          </div>
          {(docs ?? []).some((d) => !SHOWN.has(d.type)) && (
            <div>
              <h3 className="mb-2 font-bold">Other uploads</h3>
              <DocumentList docs={(docs ?? []).filter((d) => !SHOWN.has(d.type))} />
            </div>
          )}
        </div>
      </Panel>
      <Panel title="Two references">
        <p className="mb-4 text-muted-foreground">
          People who know your work and agree to a short call from our team. Not family members.
        </p>
        <References references={references ?? []} />
      </Panel>
      <Panel title="Background checks">
        <ConsentAndContinue alreadyGiven={Boolean(consent)} next={stepHref("review")} />
      </Panel>
    </WizardShell>
  )
}
