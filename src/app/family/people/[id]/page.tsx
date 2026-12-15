import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { CareCircle } from "@/components/family/care-circle"
import { ConsentForm } from "@/components/family/consent-form"
import { RecipientForm } from "@/components/family/recipient-form"
import { ArchiveRecipient } from "@/components/family/request-actions"
import { FormMessage } from "@/components/ui/field"
import { buttonVariants } from "@/components/ui/button"
import { getActiveAreas, getFamily } from "@/lib/family/data"
import { lagosDate } from "@/lib/dates"
import { CONSENT_BASIS_LABEL, type RecipientInput } from "@/lib/validation/family"

type RecipientLanguages = RecipientInput["languages"]

export const metadata: Metadata = { title: "Care details | Loving Keepers" }

export default async function RecipientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ added?: string }>
}) {
  const [{ id }, { added }] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, profile } = await getFamily()
  const [{ data: r }, areas, { data: contacts }] = await Promise.all([
    supabase
      .from("care_recipients")
      .select("*, support_passports(version, updated_at)")
      .eq("id", id)
      .eq("family_profile_id", profile.id)
      .is("archived_at", null)
      .maybeSingle(),
    getActiveAreas(),
    supabase
      .from("authorised_contacts")
      .select("id, invite_email, invite_phone, can_manage_bookings, accepted_at, profiles:contact_profile_id(full_name)")
      .eq("care_recipient_id", id)
      .is("revoked_at", null)
      .order("created_at"),
  ])
  if (!r) notFound()
  const areaChoices = areas
  const passport = r.support_passports

  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">{r.name}</h1>
      {added && (
        <div className="mt-4">
          <FormMessage tone="info">Added. Now record their consent, so you can request care for them.</FormMessage>
        </div>
      )}
      {r.consent_recorded_at && (
        <div className="mt-6">
          <Link href={`/family/requests/new?for=${r.id}`} className={buttonVariants()}>
            Request care for {r.name.split(" ")[0]}
          </Link>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-8">
        <section id="consent" className="scroll-mt-6">
          <Panel title="Consent">
            {r.consent_recorded_at ? (
              <p>
                Recorded on {lagosDate(r.consent_recorded_at)}, given by {r.consent_by}.{" "}
                {r.consent_basis ? CONSENT_BASIS_LABEL[r.consent_basis] + "." : ""}
              </p>
            ) : (
              <ConsentForm recipientId={r.id} recipientName={r.name} ageBand={r.age_band} />
            )}
          </Panel>
        </section>

        <Panel title="Special Needs Support Passport">
          <p>
            One place for how {r.name.split(" ")[0]} communicates, their routines, what upsets and calms them, and what a
            caregiver must never do. Their caregiver can read it once a booking is confirmed.
          </p>
          <p className="mt-2 text-muted-foreground">
            {passport
              ? `Version ${passport.version}, last saved ${lagosDate(passport.updated_at)}.`
              : "Not started. It is needed before booking special-needs companionship."}
          </p>
          <Link
            href={`/family/people/${r.id}/passport`}
            className={buttonVariants({ variant: "outline", className: "mt-4" })}
          >
            {passport ? "Update the passport" : "Fill in the passport"}
          </Link>
        </Panel>

        <Panel title="Family Care Circle">
          <p className="mb-5">
            Add relatives or friends who should see care updates. You choose whether each person can also request care.
            They cannot see the address or health notes.
          </p>
          <CareCircle
            recipientId={r.id}
            canInvite={Boolean(r.consent_recorded_at)}
            members={(contacts ?? []).map((c) => ({
              id: c.id,
              label: c.profiles?.full_name ?? c.invite_email ?? c.invite_phone ?? "Invited",
              canManage: c.can_manage_bookings,
              joined: Boolean(c.accepted_at),
            }))}
          />
        </Panel>

        <Panel title="Their details">
          <RecipientForm
            id={r.id}
            areas={areaChoices}
            defaults={{
              name: r.name,
              ageBand: r.age_band,
              address: r.address,
              areaId: r.area_id ?? "",
              healthNotes: r.health_notes,
              mobilityNotes: r.mobility_notes,
              routines: r.routines,
              languages: r.languages as RecipientLanguages,
              emergencyContactName: r.emergency_contact_name,
              emergencyContactPhone: r.emergency_contact_phone,
            }}
          />
        </Panel>

        <ArchiveRecipient id={r.id} name={r.name.split(" ")[0]} />
      </div>
    </>
  )
}
