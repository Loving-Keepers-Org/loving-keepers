import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BookHeart, NotebookPen, ShieldCheck, Users } from "lucide-react"
import { BackLink, Card, PageTitle, Pill, TwoCol } from "@/components/family/page-ui"
import { CareCircle } from "@/components/family/care-circle"
import { ConsentForm } from "@/components/family/consent-form"
import { RecipientForm } from "@/components/family/recipient-form"
import { ArchiveRecipient } from "@/components/family/request-actions"
import { FormMessage } from "@/components/ui/field"
import { buttonVariants } from "@/components/ui/button"
import { getAreas, getFamily, mapEnabled } from "@/lib/family/data"
import { areaLabel } from "@/lib/area-options"
import { lagosDate } from "@/lib/dates"
import { AGE_BAND_LABEL, CONSENT_BASIS_LABEL, type RecipientInput } from "@/lib/validation/family"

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
    getAreas(),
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

  const first = r.name.split(" ")[0]
  const initials = r.name
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("")
  const areaName = areaLabel(areas.find((a) => a.id === r.area_id)) || undefined

  return (
    <>
      <BackLink href="/account/people">People</BackLink>
      <PageTitle eyebrow="Person you care for" title={r.name} />
      {added && (
        <div className="mt-4">
          <FormMessage tone="info">Added. Now record their consent, so you can request care for them.</FormMessage>
        </div>
      )}

      <TwoCol
        sideFirst
        main={
          <>
            <Card id="consent" title="Consent" icon={ShieldCheck} className={r.consent_recorded_at ? undefined : "ring-2 ring-tint-marigold"} action={<Pill tone={r.consent_recorded_at ? "ok" : "act"}>{r.consent_recorded_at ? "Recorded" : "Needed"}</Pill>}>
              {r.consent_recorded_at ? (
                <p>
                  Recorded on {lagosDate(r.consent_recorded_at)}, given by {r.consent_by}. {r.consent_basis ? CONSENT_BASIS_LABEL[r.consent_basis] + "." : ""}
                </p>
              ) : (
                <ConsentForm recipientId={r.id} recipientName={r.name} ageBand={r.age_band} />
              )}
            </Card>

            <Card title="Special Needs Support Passport" icon={BookHeart} action={<Pill tone={passport ? "ok" : "quiet"}>{passport ? `Version ${passport.version}` : "Not started"}</Pill>}>
              <p>
                One place for how {first} communicates, their routines, what upsets and calms them, and what a caregiver must never do. Their caregiver can read it once a booking is
                confirmed.
              </p>
              <p className="mt-2 text-muted-foreground">{passport ? `Last saved ${lagosDate(passport.updated_at)}.` : "It is needed before booking special-needs companionship."}</p>
              <Link href={`/account/people/${r.id}/passport`} className={buttonVariants({ variant: "outline", className: "mt-4" })}>
                {passport ? "Update the passport" : "Fill in the passport"}
              </Link>
            </Card>

            <Card title="Family Care Circle" icon={Users}>
              <p className="mb-5">Add relatives or friends who should see care updates. You choose whether each person can also request care. They cannot see the address or health notes.</p>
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
            </Card>

            <Card title="Their details" icon={NotebookPen}>
              <RecipientForm
                id={r.id}
                areas={areaChoices}
                map={mapEnabled()}
                defaults={{
                  name: r.name,
                  ageBand: r.age_band,
                  address: r.address,
                  areaId: r.area_id ?? "",
                  lat: r.lat,
                  lng: r.lng,
                  healthNotes: r.health_notes,
                  mobilityNotes: r.mobility_notes,
                  routines: r.routines,
                  languages: r.languages as RecipientLanguages,
                  emergencyContactName: r.emergency_contact_name,
                  emergencyContactPhone: r.emergency_contact_phone,
                }}
              />
            </Card>
            <div className="px-1">
              <ArchiveRecipient id={r.id} name={first} />
            </div>
          </>
        }
        side={
          <>
            <section className="flex flex-col items-center rounded-2xl bg-card p-6 text-center ring-1 ring-line">
              <span aria-hidden className="inline-flex size-20 items-center justify-center rounded-full bg-tint-lilac text-2xl font-bold">
                {initials}
              </span>
              <p className="mt-3 text-xl font-bold">{r.name}</p>
              <p className="text-muted-foreground">
                {AGE_BAND_LABEL[r.age_band]}
                {areaName ? `, ${areaName}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                <Pill tone={r.consent_recorded_at ? "ok" : "act"}>{r.consent_recorded_at ? "Consent recorded" : "Consent needed"}</Pill>
                {passport && <Pill tone="quiet">Passport v{passport.version}</Pill>}
              </div>
              {r.consent_recorded_at ? (
                <Link href={`/account/requests/new?for=${r.id}`} className={buttonVariants({ className: "mt-5 w-full" })}>
                  Request care for {first}
                </Link>
              ) : (
                <a href="#consent" className={buttonVariants({ className: "mt-5 w-full" })}>
                  Record consent
                </a>
              )}
            </section>
          </>
        }
      />
    </>
  )
}
