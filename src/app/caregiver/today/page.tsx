import type { Metadata } from "next"
import { Band, Lift } from "@/components/portal/band"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CheckCircle2, MapPin, Navigation, Phone, ShieldAlert, Sun } from "lucide-react"
import { AlertButtons } from "@/components/shift/alert-buttons"
import { CheckInButton, CheckOutForm } from "@/components/shift/check-controls"
import { getMyCaregiver } from "@/lib/caregiver/data"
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

  const header = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" }).format(now)

  return (
    <>
      <Band eyebrow={header} title="Today" />
      <Lift>
        {error && (
          <p role="alert" className="rounded-2xl bg-surface p-5 font-bold text-destructive ring-1 ring-line">
            Your shifts could not be loaded. Refresh the page.
          </p>
        )}
        {!error && current.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl bg-card p-8 text-center ring-1 ring-line">
            <span aria-hidden className="inline-flex size-14 items-center justify-center rounded-full bg-tint-sky">
              <Sun className="size-7" />
            </span>
            <p className="mt-3 text-lg font-bold">No visits today</p>
            <Link href="/caregiver/offers" className="mt-2 inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-4">
              See your offers
            </Link>
          </div>
        )}

        <ul className="flex flex-col gap-6">
          {current.map((s) => {
            const mapUrl = s.lat !== null && s.lng !== null ? `https://maps.google.com/?q=${s.lat},${s.lng}` : s.address ? `https://maps.google.com/?q=${encodeURIComponent(s.address)}` : null
            const state = !s.paid ? "unpaid" : s.check_out_at ? "done" : s.check_in_at ? "in" : "ready"
            const pill = { unpaid: ["Waiting for payment", "bg-tint-marigold"], done: ["Done", "bg-tint-lilac"], in: ["In progress", "bg-accent text-white"], ready: ["Ready to check in", "bg-tint-sky"] }[state]
            const notes = [
              ["Moving around", s.mobility_notes],
              ["Health notes", s.health_notes],
              ["Routines", s.routines],
            ].filter((n): n is [string, string] => !!n[1])
            return (
              <li key={`${s.booking_id}-${s.slot_start}`} className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
                <div className="flex items-center gap-4 p-5 sm:p-6">
                  <span className="flex w-20 shrink-0 flex-col items-center rounded-xl bg-mist py-2.5 text-center">
                    <span className="text-lg leading-tight font-bold">{time.format(new Date(s.slot_start))}</span>
                    <span className="text-sm text-muted-foreground">to {time.format(new Date(s.slot_end))}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-bold">{s.recipient_first_name}</span>
                    <span className="block text-muted-foreground">
                      {s.service_name}
                      {s.area_name ? ` · ${s.area_name}` : ""}
                    </span>
                    <span className={`mt-1.5 inline-flex rounded-full px-2.5 py-0.5 text-sm font-bold ${pill[1]}`}>{pill[0]}</span>
                  </span>
                </div>

                <div className="flex flex-col gap-5 border-t border-line p-5 sm:p-6">
                  {!s.paid ? (
                    <p className="rounded-xl bg-tint-marigold/50 p-4">The family has not paid yet. Do not go until this page shows the address.</p>
                  ) : (
                    <>
                      <div className="flex flex-col gap-3 rounded-xl bg-mist p-4 sm:flex-row sm:items-center sm:justify-between">
                        <span className="flex gap-3">
                          <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
                          <span>{s.address}</span>
                        </span>
                        {mapUrl && (
                          <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-surface px-4 font-bold ring-1 ring-line hover:bg-line">
                            <Navigation aria-hidden className="size-4" />
                            Open in maps
                          </a>
                        )}
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Note title={`About ${s.recipient_first_name}`}>{AGE_BAND_LABEL[s.age_band]}</Note>
                        {notes.map(([t, v]) => (
                          <Note key={t} title={t}>
                            {v}
                          </Note>
                        ))}
                        <div className="sm:col-span-2">
                          <Note title="Duties">{s.duties || "Ask our team."}</Note>
                        </div>
                      </div>

                      {s.emergency_contact_phone && (
                        <a href={`tel:${s.emergency_contact_phone}`} className="inline-flex min-h-11 items-center gap-2 self-start font-bold underline underline-offset-4">
                          <Phone aria-hidden className="size-4" />
                          Emergency contact: {s.emergency_contact_name || "Call"} on {s.emergency_contact_phone}
                        </a>
                      )}

                      <div className="rounded-xl ring-2 ring-accent/30 p-4">
                        {s.check_out_at ? (
                          <p className="flex items-center gap-2 font-bold">
                            <CheckCircle2 aria-hidden className="size-5 text-accent" />
                            Checked in {time.format(new Date(s.check_in_at!))}, checked out {time.format(new Date(s.check_out_at))}. Thank you.
                          </p>
                        ) : s.visit_id && s.check_in_at ? (
                          <div className="flex flex-col gap-4">
                            <p className="flex items-center gap-2 font-bold">
                              <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-accent" />
                              Checked in at {time.format(new Date(s.check_in_at))}
                            </p>
                            <CheckOutForm
                              visitId={s.visit_id}
                              bookingId={s.booking_id}
                              serviceCode={s.service_code}
                              recipientFirstName={s.recipient_first_name}
                              incidentFiled={reportFiled(s.booking_id, s.visit_id, s.check_in_at)}
                            />
                          </div>
                        ) : (
                          <CheckInButton bookingId={s.booking_id} slotStart={s.slot_start} />
                        )}
                      </div>

                      <section aria-label={s.check_out_at ? `After ${s.recipient_first_name}'s visit` : `Help during ${s.recipient_first_name}'s visit`} className="flex flex-col gap-3 rounded-xl bg-tint-coral/40 p-4">
                        <p className="flex items-center gap-2 font-bold">
                          <ShieldAlert aria-hidden className="size-5" />
                          {s.check_out_at ? "Remembered something that went wrong?" : "If something goes wrong"}
                        </p>
                        <AlertButtons
                          bookingId={s.booking_id}
                          side="caregiver"
                          emergencyNumber={emergencyNumber}
                          coordinatorPhone={numbers?.coordinator_phone ?? null}
                          emergencyContact={!s.check_out_at && s.emergency_contact_phone ? { name: s.emergency_contact_name || "the emergency contact", phone: s.emergency_contact_phone } : null}
                          visitId={s.visit_id}
                          recipientFirstName={s.recipient_first_name}
                          incidentOnly={!!s.check_out_at}
                        />
                      </section>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        {later.length > 0 && (
          <section aria-labelledby="later-heading" className="mt-10">
            <h2 id="later-heading" className="text-xl">
              Coming up
            </h2>
            <ul className="mt-3 flex flex-col divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
              {later.map((s) => (
                <li key={`${s.booking_id}-${s.slot_start}`} className="flex items-center gap-4 px-5 py-3">
                  <span className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-mist py-1.5 text-center">
                    <span className="text-[0.8125rem] font-bold text-accent uppercase">{short.format(new Date(s.slot_start)).split(" ")[1]}</span>
                    <span className="text-xl leading-none font-bold">{short.format(new Date(s.slot_start)).split(" ")[0]}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">
                      {time.format(new Date(s.slot_start))}: {s.recipient_first_name}
                    </span>
                    <span className="block text-base text-muted-foreground">
                      {s.service_name}
                      {s.area_name ? ` · ${s.area_name}` : ""}
                    </span>
                    {!s.paid && <span className="mt-1 inline-flex rounded-full bg-tint-marigold px-2.5 py-0.5 text-sm font-bold whitespace-nowrap">Not paid yet</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Lift>
    </>
  )
}

const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-bold tracking-wide text-muted-foreground uppercase">{title}</p>
      <p className="mt-0.5 whitespace-pre-line">{children}</p>
    </div>
  )
}
