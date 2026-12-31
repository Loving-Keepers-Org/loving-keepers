import type { Metadata } from "next"
import Link from "next/link"
import { RequestWizard, type WizardPackage } from "@/components/family/request-wizard"
import { buttonVariants } from "@/components/ui/button"
import { getFamily, getRecipients } from "@/lib/family/data"
import { lagosToday } from "@/lib/validation/caregiver"

export const metadata: Metadata = { title: "Request care | Loving Keepers" }

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export default async function NewRequest({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const { for: initial } = await searchParams
  const { supabase } = await getFamily()
  const [own, circles, services, packages, lead] = await Promise.all([
    getRecipients(),
    supabase.rpc("my_care_circles"),
    supabase.from("services").select("code, name, description, min_hours").eq("active", true).order("sort_order"),
    supabase.from("packages").select("code, name, kind, days, hours, service_code").eq("active", true).order("sort_order"),
    supabase.from("settings").select("key, value").in("key", ["min_lead_time_hours", "max_advance_days"]),
  ])

  const recipients = [
    ...own.filter((r) => r.consent_recorded_at).map((r) => ({ id: r.id, name: r.name })),
    ...(circles.data ?? [])
      .filter((c) => c.accepted_at && c.can_manage_bookings)
      .map((c) => ({ id: c.care_recipient_id, name: c.recipient_name, note: `In ${c.family_name}'s care circle` })),
  ]
  const waiting = own.filter((r) => !r.consent_recorded_at)

  if (recipients.length === 0) {
    return (
      <>
        <h1 className="text-3xl">Request care</h1>
        <p className="mt-3">
          {waiting.length > 0
            ? `Record consent for ${waiting[0].name} first. Then you can request care.`
            : "First, add the person who needs care."}
        </p>
        <Link
          href={waiting.length > 0 ? `/family/people/${waiting[0].id}#consent` : "/family/people/new"}
          className={buttonVariants({ className: "mt-6" })}
        >
          {waiting.length > 0 ? "Record consent" : "Add someone who needs care"}
        </Link>
      </>
    )
  }

  const today = lagosToday()
  const leadHours = Number(lead.data?.find((r) => r.key === "min_lead_time_hours")?.value ?? 24)
  const maxDays = Number(lead.data?.find((r) => r.key === "max_advance_days")?.value ?? 90)
  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">Request care</h1>
      <p className="mt-3 text-muted-foreground">
        The price updates as you go. Nothing is charged until you choose a caregiver.
      </p>
      <div className="mt-8">
        <RequestWizard
          recipients={recipients}
          services={(services.data ?? []).map((s) => ({ code: s.code, name: s.name, description: s.description, minHours: Number(s.min_hours) }))}
          packages={(packages.data ?? []).map(
            (p): WizardPackage => ({ code: p.code, name: p.name, kind: p.kind, days: p.days, hours: Number(p.hours), serviceCode: p.service_code }),
          )}
          minDate={addDays(today, Math.floor(leadHours / 24))}
          maxDate={addDays(today, maxDays)}
          leadHours={leadHours}
          initialRecipient={recipients.some((r) => r.id === initial) ? initial : undefined}
        />
      </div>
    </>
  )
}
