import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { BookingFlow, type FlowRates } from "@/components/site/booking-flow"
import { getSession } from "@/lib/auth/session"
import { getPublicRates } from "@/lib/public/rates"
import { getAreas, mapEnabled } from "@/lib/areas"
import { createClient } from "@/lib/supabase/server"
import { lagosToday } from "@/lib/validation/caregiver"

export const metadata: Metadata = {
  title: "Request care | Loving Keepers",
  description: "Tell us who needs care and when. You only create an account when you send your request.",
  alternates: { canonical: "/book" },
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// The public booking flow. Anyone can fill it in; an account is needed only to send it.
export default async function BookPage({ searchParams }: { searchParams: Promise<{ resume?: string; service?: string; area?: string }> }) {
  const params = await searchParams
  const resume = params.resume === "1"
  const session = await getSession()

  if (session) {
    const { role, setup_required } = session.profile
    if (setup_required) redirect(`/welcome?as=family&next=${encodeURIComponent("/book?resume=1")}`)
    // Families who already have someone set up use the portal's request form (it lists them).
    if (role === "family" && !resume) {
      const supabase = await createClient()
      const { count } = await supabase
        .from("care_recipients")
        .select("id", { count: "exact", head: true })
        .eq("family_profile_id", session.profile.id)
        .is("archived_at", null)
        .not("consent_recorded_at", "is", null)
      if (count) redirect("/account/requests/new")
    }
  }

  const [rates, areas] = await Promise.all([getPublicRates(), getAreas()])
  if (!rates || !areas.length) {
    return (
      <main id="main" className="mx-auto max-w-2xl px-5 py-24">
        <h1 className="text-4xl">Request care</h1>
        <p className="mt-4 text-lg">Booking is not available just now. Please try again in a few minutes.</p>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Back to the home page
        </Link>
      </main>
    )
  }

  const flowRates: FlowRates = {
    services: [...rates.services, ...rates.carePackages].map((s) => ({
      code: s.code,
      isPackage: "components" in s,
      name: s.name,
      description: s.description,
      hourlyKobo: s.hourlyRateKobo,
      minHours: Math.max(s.minHours, rates.minHours),
      transportAtCost: s.transportAtCost,
      needsReview: s.needsReview,
    })),
    packages: rates.packages
      .filter((p) => p.kind === "shift" || p.kind === "weekly" || p.kind === "monthly")
      .map((p) => ({
        code: p.code,
        name: p.name,
        kind: p.kind as "shift" | "weekly" | "monthly",
        days: p.days,
        hours: p.hours,
        serviceCode: p.serviceCode,
        priceKobo: p.priceKobo,
        specialNeedsUplift: p.specialNeedsUplift,
      })),
    areas,
    map: mapEnabled(),
    feeBps: rates.familyFeeBps,
    specialNeedsUpliftBps: rates.specialNeedsUpliftBps,
    careAssessmentFeeKobo: rates.careAssessmentFeeKobo,
    dated: { weekendBps: rates.weekendUpliftBps, holidayBps: rates.holidayUpliftBps, holidays: rates.holidays.map((h) => h.day) },
  }

  const today = lagosToday()
  return (
    <BookingFlow
      rates={flowRates}
      initialService={typeof params.service === "string" ? params.service : undefined}
      initialArea={typeof params.area === "string" && /^[0-9a-f-]{36}$/i.test(params.area) ? params.area : undefined}
      minDate={addDays(today, Math.ceil(rates.minLeadTimeHours / 24))}
      reviewMinDate={addDays(today, Math.ceil(rates.reviewLeadTimeHours / 24))}
      maxDate={addDays(today, rates.maxAdvanceDays)}
      account={
        session
          ? { signedIn: true, firstName: session.profile.full_name.split(" ")[0] ?? "", isFamily: session.profile.role === "family" }
          : { signedIn: false }
      }
      resume={resume}
    />
  )
}
