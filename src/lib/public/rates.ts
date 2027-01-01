import "server-only"
import { createPublicClient } from "@/lib/supabase/public"
import type { PackageKind } from "@/lib/packages"

export type CancellationRule = { min_hours_before: number; caregiver_share_bps: number }

type PublicService = { code: string; name: string; description: string; hourlyRateKobo: number; minHours: number; needsReview: boolean; transportAtCost: boolean }

export type PublicRates = {
  /** Single services, the ones caregivers are approved for. */
  services: PublicService[]
  /** Care packages: monthly plans that combine services, with the services each includes. Booked like a service. */
  carePackages: (PublicService & { components: string[] })[]
  packages: { code: string; name: string; kind: PackageKind; days: number; hours: number; serviceCode: string | null; priceKobo: number; commissionBps: number; specialNeedsUplift: boolean; needsReview: boolean }[]
  areas: string[]
  familyFeeBps: { local: number; international: number }
  commissionBps: { hourly: number; shift: number; weekly: number; monthly: number }
  careAssessmentFeeKobo: number
  specialNeedsUpliftBps: number
  /** Extra for each care day on a weekend or a public holiday, in basis points (0 when not set). */
  weekendUpliftBps: number
  holidayUpliftBps: number
  /** Public holidays from today on, as YYYY-MM-DD, with their names. */
  holidays: { day: string; name: string }[]
  minHours: number
  minLeadTimeHours: number
  /** Notice for care the team reviews first (sensitive care, care packages). */
  reviewLeadTimeHours: number
  /** How many days ahead a family can book. */
  maxAdvanceDays: number
  reviewWindowHours: number
  payoutDelayHours: number
  familyCancellation: CancellationRule[]
  paymentMode: string
  /** Months of the caregiver's pay charged if a family employs them directly; null if not set. */
  buyoutMonths: number | null
  /** Shown next to the emergency button and on the safety pages. */
  emergencyNumber: string
}

/**
 * The live rate card for the public site, read from the services, packages and settings tables so
 * a change in admin shows on the site. Returns null if the database can't be reached; pages then
 * leave prices out rather than show wrong ones.
 */
export async function getPublicRates(): Promise<PublicRates | null> {
  // One retry: a brief network failure while a page is built would otherwise leave it without
  // prices until the next rebuild.
  return (await loadRates()) ?? (await new Promise((r) => setTimeout(r, 500)).then(loadRates))
}

async function loadRates(): Promise<PublicRates | null> {
  const supabase = createPublicClient()
  if (!supabase) return null
  try {
    const today = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10) // Lagos is UTC+1
    const [services, packages, settings, areas, holidays] = await Promise.all([
      supabase.from("services").select("*").eq("active", true).order("sort_order"),
      supabase.from("packages").select("*").eq("active", true).order("sort_order"),
      supabase.from("settings").select("key, value").eq("is_public", true),
      supabase.from("service_areas").select("name, state").eq("active", true).order("state").order("name"),
      supabase.from("public_holidays").select("day, name").gte("day", today).order("day"),
    ])
    const failed = services.error ?? packages.error ?? settings.error ?? areas.error
    if (failed || !services.data || !packages.data || !areas.data) {
      console.error("Rate card could not be loaded", failed?.message)
      return null
    }
    const s = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value])) as Record<string, unknown>
    const need = ["family_fee_bps", "commission_bps", "care_assessment_fee_kobo", "special_needs_package_uplift_bps", "min_hours", "min_lead_time_hours", "cancellation_rules", "payment_mode", "review_window_hours", "payout_delay_hours"]
    const missing = need.filter((k) => s[k] === undefined)
    if (missing.length) {
      console.error("Rate card settings missing", missing.join(", "))
      return null
    }

    const service = (r: (typeof services.data)[number]): PublicService => ({
      code: r.code,
      name: r.name,
      description: r.description,
      hourlyRateKobo: Number(r.hourly_rate_kobo),
      minHours: Number(r.min_hours),
      needsReview: r.needs_review,
      transportAtCost: r.transport_at_cost,
    })
    return {
      services: services.data.filter((r) => !r.components).map(service),
      carePackages: services.data.flatMap((r) => (r.components ? [{ ...service(r), components: r.components }] : [])),
      packages: packages.data.map((r) => ({
        code: r.code,
        name: r.name,
        kind: r.kind,
        days: r.days,
        hours: Number(r.hours),
        serviceCode: r.service_code,
        priceKobo: Number(r.price_kobo),
        commissionBps: r.commission_bps,
        specialNeedsUplift: r.special_needs_uplift,
        needsReview: r.needs_review,
      })),
      areas: areas.data.map((a) => (a.state ? `${a.name}, ${a.state}` : a.name)),
      familyFeeBps: s.family_fee_bps as PublicRates["familyFeeBps"],
      commissionBps: s.commission_bps as PublicRates["commissionBps"],
      careAssessmentFeeKobo: Number(s.care_assessment_fee_kobo),
      specialNeedsUpliftBps: Number(s.special_needs_package_uplift_bps),
      weekendUpliftBps: Number(s.weekend_uplift_bps ?? 0),
      holidayUpliftBps: Number(s.holiday_uplift_bps ?? 0),
      // Holidays are optional: without them, prices still show (holiday rates are then left out).
      holidays: holidays.error ? [] : (holidays.data ?? []),
      minHours: Number(s.min_hours),
      minLeadTimeHours: Number(s.min_lead_time_hours),
      reviewLeadTimeHours: Number(s.review_lead_time_hours ?? 72),
      maxAdvanceDays: Number(s.max_advance_days ?? 90),
      reviewWindowHours: Number(s.review_window_hours),
      payoutDelayHours: Number(s.payout_delay_hours),
      familyCancellation: ((s.cancellation_rules as { family?: CancellationRule[] }).family ?? []).toSorted(
        (a, b) => b.min_hours_before - a.min_hours_before,
      ),
      paymentMode: String(s.payment_mode),
      emergencyNumber: typeof s.emergency_number === "string" && s.emergency_number ? s.emergency_number : "112",
      buyoutMonths: s.buyout_months_of_pay === undefined ? null : Number(s.buyout_months_of_pay),
    }
  } catch (e) {
    console.error("Rate card could not be loaded", e)
    return null
  }
}

/** 2000 basis points → "20%". */
export const percent = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`

/** What happens to the caregiver's pay when a family raises a problem. Only promises a hold when the money is actually held. */
export function disputeSentence(rates: PublicRates | null): string {
  return rates?.paymentMode === "hold_and_release"
    ? "The caregiver's pay for the part in question is held while our team looks into it and records a decision. The rest is paid as normal."
    : "Our team looks into it, talks to you and the caregiver, and records a decision. If part of the price should come back to you, we refund it."
}

type PublicPackage = PublicRates["packages"][number]

/**
 * Splits the rate card for display. Standard services have at most one daily, weekly and monthly
 * plan each, shown as a price grid. Services with several plans of one kind (hospital support's
 * accompaniment and bedside shifts) are listed plan by plan instead.
 */
export function rateCardLayout(rates: PublicRates) {
  const grid: { service: PublicRates["services"][number]; plans: Partial<Record<PackageKind, PublicPackage>> }[] = []
  const listed: { service: PublicRates["services"][number]; plans: PublicPackage[] }[] = []
  for (const service of rates.services) {
    const plans = rates.packages.filter((p) => p.serviceCode === service.code || p.serviceCode === null)
    if (!plans.length) continue
    const byKind: Partial<Record<PackageKind, PublicPackage>> = {}
    let single = true
    for (const p of plans) {
      if (byKind[p.kind]) single = false
      else byKind[p.kind] = p
    }
    if (single) grid.push({ service, plans: byKind })
    else listed.push({ service, plans })
  }
  return { grid, listed }
}

/** The lowest daily, weekly and monthly price across the standard services, for "from ₦…" lines. */
export function lowestByKind(rates: PublicRates) {
  const out: Partial<Record<PackageKind, PublicPackage>> = {}
  for (const { plans } of rateCardLayout(rates).grid) {
    for (const p of Object.values(plans)) {
      const cur = out[p.kind]
      if (!cur || p.priceKobo < cur.priceKobo) out[p.kind] = p
    }
  }
  return out
}
