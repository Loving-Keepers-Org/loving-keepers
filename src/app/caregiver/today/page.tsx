import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { AlertButtons } from "@/components/shift/alert-buttons"
import { CheckInButton, CheckOutForm } from "@/components/shift/check-controls"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { lagosDateTime } from "@/lib/dates"
import { AGE_BAND_LABEL } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Today | Loving Keepers" }
export const dynamic = "force-dynamic"

const time = new Intl.DateTimeFormat("en-NG", { timeStyle: "short", timeZone: "Africa/Lagos" })
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" })

export default async function TodayPage() {
  const { caregiver, supabase } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")
  const now = new Date()
  const [{ data: shifts, error }, { data: numbers }] = await Promise.all([
    supabase.rpc("my_shifts", { p_from: new Date(now.getTime() - 12 * 3600_000).toISOString(), p_to: new Date(now.getTime() + 8 * 86400_000).toISOString() }),
    supabase.rpc("contact_numbers").maybeSingle(),
  ])
  const today = day.format(now)
  const all = (shifts ?? []).filter((s) => !s.check_out_at || day.format(new Date(s.check_out_at)) === today)
  const current = all.filter((s) => day.format(new Date(s.slot_start)) <= today || (s.check_in_at && !s.check_out_at))
  const later = all.filter((s) => !current.includes(s))
  const emergencyNumber = numbers?.emergency_number ?? "112"
  // Incident reports already sent for these bookings, so the visit log knows one exists.
  const bookingIds = [...new Set(current.map((s) => s.booking_id))]
  const { data: reports } = bookingIds.length
    ? await supabase.from("incident_reports").select("booking_id, visit_id, created_at").in("booking_id", bookingIds)
    : { data: [] as { booking_id: string; visit_id: string | null; created_at: string }[] }
  const reportFiled = (bookingId: string, visitId: string | null, checkInAt: string | null) =>
    (reports ?? []).some((r) => r.booking_id === bookingId && ((visitId && r.visit_id === visitId) || (checkInAt && r.created_at >= checkInAt)))

  return (
    <>
      <Link href="/caregiver" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">Today</h1>
      {error && (
        <p role="alert" className="mt-6 font-bold text-destructive">
          Your shifts could not be loaded. Refresh the page.
        </p>
      )}
      {!error && current.length === 0 && (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">
          No visits today.{" "}
          <Link href="/caregiver/offers" className="underline underline-offset-4">
            See your offers
          </Link>
          .
        </p>
      )}

      <ul className="mt-6 flex flex-col gap-6">
        {current.map((s) => {
          const mapUrl = s.lat !== null && s.lng !== null ? `https://maps.google.com/?q=${s.lat},${s.lng}` : s.address ? `https://maps.google.com/?q=${encodeURIComponent(s.address)}` : null
          return (
            <li key={`${s.booking_id}-${s.slot_start}`} className="flex flex-col gap-5 rounded-xl bg-card p-5 ring-1 ring-border sm:p-6">
              <div>
                <h2 className="text-2xl">
                  {time.format(new Date(s.slot_start))} to {time.format(new Date(s.slot_end))}: {s.recipient_first_name}
                </h2>
                <p className="mt-1 text-muted-foreground">
                  {s.service_name}
                  {s.area_name ? `, ${s.area_name}` : ""}
                </p>
              </div>

              {!s.paid ? (
                <p>The family has not paid yet. Do not go until this page shows the address.</p>
              ) : (
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
                  <dt className="font-bold">Address</dt>
                  <dd>
                    {s.address}
                    {mapUrl && (
                      <a href={mapUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center underline underline-offset-4">
                        Open in maps
                      </a>
                    )}
                  </dd>
                  <dt className="font-bold">About {s.recipient_first_name}</dt>
                  <dd>{AGE_BAND_LABEL[s.age_band]}</dd>
                  {s.mobility_notes && (
                    <>
                      <dt className="font-bold">Moving around</dt>
                      <dd className="whitespace-pre-line">{s.mobility_notes}</dd>
                    </>
                  )}
                  {s.health_notes && (
                    <>
                      <dt className="font-bold">Health notes</dt>
                      <dd className="whitespace-pre-line">{s.health_notes}</dd>
                    </>
                  )}
                  {s.routines && (
                    <>
                      <dt className="font-bold">Routines</dt>
                      <dd className="whitespace-pre-line">{s.routines}</dd>
                    </>
                  )}
                  <dt className="font-bold">Duties</dt>
                  <dd className="whitespace-pre-line">{s.duties || "Ask the coordinator."}</dd>
                  {s.emergency_contact_phone && (
                    <>
                      <dt className="font-bold">Emergency contact</dt>
                      <dd>
                        <a href={`tel:${s.emergency_contact_phone}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                          {s.emergency_contact_name || "Call"} on {s.emergency_contact_phone}
                        </a>
                      </dd>
                    </>
                  )}
                </dl>
              )}

              {s.paid &&
                (s.check_out_at ? (
                  <p className="font-bold">
                    Checked in {time.format(new Date(s.check_in_at!))}, checked out {time.format(new Date(s.check_out_at))}. Thank you.
                  </p>
                ) : s.visit_id && s.check_in_at ? (
                  <>
                    <p className="font-bold">Checked in at {time.format(new Date(s.check_in_at))}.</p>
                    <CheckOutForm
                      visitId={s.visit_id}
                      bookingId={s.booking_id}
                      serviceCode={s.service_code}
                      recipientFirstName={s.recipient_first_name}
                      incidentFiled={reportFiled(s.booking_id, s.visit_id, s.check_in_at)}
                    />
                  </>
                ) : (
                  <CheckInButton bookingId={s.booking_id} slotStart={s.slot_start} />
                ))}

              {s.paid && !s.check_out_at && (
                <section aria-label={`Help during ${s.recipient_first_name}'s visit`} className="flex flex-col gap-3 rounded-lg bg-mist p-4">
                  <p className="font-bold">If something goes wrong</p>
                  <AlertButtons
                    bookingId={s.booking_id}
                    side="caregiver"
                    emergencyNumber={emergencyNumber}
                    coordinatorPhone={numbers?.coordinator_phone ?? null}
                    emergencyContact={s.emergency_contact_phone ? { name: s.emergency_contact_name || "the emergency contact", phone: s.emergency_contact_phone } : null}
                    visitId={s.visit_id}
                    recipientFirstName={s.recipient_first_name}
                  />
                </section>
              )}

              {s.paid && s.check_out_at && (
                <section aria-label={`After ${s.recipient_first_name}'s visit`} className="flex flex-col gap-3 rounded-lg bg-mist p-4">
                  <p className="font-bold">Remembered something that went wrong?</p>
                  <AlertButtons
                    bookingId={s.booking_id}
                    side="caregiver"
                    emergencyNumber={emergencyNumber}
                    coordinatorPhone={numbers?.coordinator_phone ?? null}
                    visitId={s.visit_id}
                    recipientFirstName={s.recipient_first_name}
                    incidentOnly
                  />
                </section>
              )}
            </li>
          )
        })}
      </ul>

      {later.length > 0 && (
        <section aria-labelledby="later-heading" className="mt-10">
          <h2 id="later-heading" className="text-2xl">
            Coming up
          </h2>
          <ul className="mt-4 flex flex-col gap-2">
            {later.map((s) => (
              <li key={`${s.booking_id}-${s.slot_start}`} className="rounded-md bg-mist px-3 py-2.5">
                <span className="font-bold">
                  {lagosDateTime(s.slot_start)}: {s.recipient_first_name}
                </span>
                <span className="block text-base text-muted-foreground">
                  {s.service_name}
                  {s.area_name ? `, ${s.area_name}` : ""}
                  {s.paid ? "" : ". Waiting for the family to pay."}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
