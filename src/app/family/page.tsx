import type { Metadata } from "next"
import Link from "next/link"
import { Panel } from "@/components/caregiver/wizard-shell"
import { SharedCircles } from "@/components/family/care-circle"
import { buttonVariants } from "@/components/ui/button"
import { getFamily, getRecipients } from "@/lib/family/data"
import { lagosDateTime } from "@/lib/dates"
import { BOOKING_STATUS_LABEL } from "@/lib/family/booking"
import { AGE_BAND_LABEL, REQUEST_STATUS_LABEL } from "@/lib/validation/family"

export const metadata: Metadata = {
  title: "Your family dashboard | Loving Keepers",
}

export default async function FamilyHome() {
  const { supabase, profile } = await getFamily()
  const [recipients, requests, circles] = await Promise.all([
    getRecipients(),
    supabase
      .from("booking_requests")
      .select("id, status, start_at, hours, service_code, care_recipient_id, care_recipients(name), services(name), bookings(id, status)")
      .order("start_at", { ascending: false })
      .limit(20),
    supabase.rpc("my_care_circles"),
  ])
  const firstName = profile.full_name.split(" ")[0]
  const shared = circles.data ?? []
  // Care circle members can't read the recipient's record, so their names come from the circle.
  const circleName = new Map(shared.map((c) => [c.care_recipient_id, c.recipient_name]))
  const canRequest = recipients.some((r) => r.consent_recorded_at) || shared.some((c) => c.accepted_at && c.can_manage_bookings)

  return (
    <>
      <h1 className="text-3xl">Welcome, {firstName}</h1>
      <div className="mt-6 flex flex-wrap gap-3">
        {canRequest ? (
          <Link href="/family/requests/new" className={buttonVariants()}>
            Request care
          </Link>
        ) : null}
        <Link
          href="/family/people/new"
          className={buttonVariants({
            variant: canRequest ? "outline" : "default",
          })}
        >
          Add someone who needs care
        </Link>
      </div>

      <div className="mt-10 flex flex-col gap-8">
        <Panel title="Your requests">
          {(requests.data ?? []).length === 0 ? (
            <p className="text-muted-foreground">
              No requests yet. When you send one, a coordinator sends you 1 to 3 caregivers to choose from.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {requests.data!.map((r) => {
                const live = r.bookings.find((b) => b.status !== "cancelled")
                return (
                  <li key={r.id}>
                    <Link
                      href={live ? `/family/bookings/${live.id}` : `/family/requests/${r.id}`}
                      className="flex min-h-11 flex-col rounded-md bg-mist px-3 py-2.5 hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="font-bold">
                        {r.services?.name ?? r.service_code} for{" "}
                        {r.care_recipients?.name ?? circleName.get(r.care_recipient_id) ?? "your relative"}
                      </span>
                      <span className="text-base text-muted-foreground">
                        {lagosDateTime(r.start_at)} · {live ? BOOKING_STATUS_LABEL[live.status] : REQUEST_STATUS_LABEL[r.status]}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel title="People you care for">
          {recipients.length === 0 ? (
            <p className="text-muted-foreground">
              Start by adding the person who needs care: their details, an emergency contact, and their consent.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recipients.map((r) => {
                const passport = r.support_passports
                return (
                  <li key={r.id}>
                    <Link
                      href={`/family/people/${r.id}`}
                      className="flex min-h-11 flex-col rounded-md bg-mist px-3 py-2.5 hover:bg-line focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="font-bold">{r.name}</span>
                      <span className="text-base text-muted-foreground">
                        {AGE_BAND_LABEL[r.age_band]}
                        {r.service_areas?.name ? `, ${r.service_areas.name}` : ""}.{" "}
                        {r.consent_recorded_at ? "Consent recorded." : "Consent still needed."}
                        {passport ? ` Support passport version ${passport.version}.` : ""}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        {shared.length > 0 && (
          <Panel title="Care circles you are part of">
            <SharedCircles
              circles={shared.map((c) => ({
                id: c.id,
                recipientName: c.recipient_name,
                familyName: c.family_name,
                canManage: c.can_manage_bookings,
                accepted: Boolean(c.accepted_at),
              }))}
            />
          </Panel>
        )}
      </div>
    </>
  )
}
