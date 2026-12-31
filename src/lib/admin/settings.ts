// The settings editor: what each setting means, how it is shown (percent, naira, hours) and how a typed
// value turns back into what is stored (basis points, kobo, whole numbers). The same limits are enforced
// again by the database trigger private.validate_setting, which is the final word.

export type Kind = "percent" | "naira" | "int" | "mb" | "text"

export type Part = {
  /** Key inside an object setting; absent for a plain value. */
  sub?: string
  label: string
  kind: Kind
  /** Shown after the number: "hours", "minutes". */
  unit?: string
  /** Limits in stored units (bps, kobo, bytes, whole numbers). */
  min?: number
  max?: number
  pattern?: RegExp
  patternMessage?: string
}

export type SettingDef = { key: string; label: string; hint: string; group: Group; parts: Part[] }
export type Group = "money" | "booking" | "shift" | "matching" | "contact" | "records"

export const GROUP_TITLE: Record<Group, string> = {
  money: "Commission and fees",
  booking: "Booking rules",
  shift: "Shift day and payouts",
  matching: "Matching and reliability",
  contact: "Contact numbers and site address",
  records: "Documents and agreement versions",
}

const pct = (sub: string, label: string, max: number): Part => ({ sub, label, kind: "percent", min: 0, max })
const weight = (sub: string, label: string): Part => ({ sub, label, kind: "int", min: 0, max: 100 })

export const SETTING_DEFS: SettingDef[] = [
  {
    key: "commission_bps",
    label: "Commission",
    hint: "Taken from the care price before the caregiver is paid. Packages have their own commission in the rate card.",
    group: "money",
    parts: [
      pct("shift", "Daily", 5000),
      pct("weekly", "Weekly", 5000),
      pct("monthly", "Monthly", 5000),
    ],
  },
  {
    key: "family_fee_bps",
    label: "Booking fee paid by families",
    hint: "Added on top of the care price to cover card charges.",
    group: "money",
    parts: [pct("local", "Cards from Nigeria", 2000), pct("international", "Cards from outside Nigeria", 2000)],
  },
  {
    key: "care_assessment_fee_kobo",
    label: "Care assessment fee",
    hint: "Charged for a sensitive request before matching.",
    group: "money",
    parts: [{ label: "Fee", kind: "naira", min: 0, max: 10_000_000 }],
  },
  {
    key: "family_care_circle_monthly_kobo",
    label: "Family Care Circle, per month",
    hint: "The monthly subscription price.",
    group: "money",
    parts: [{ label: "Price", kind: "naira", min: 0, max: 10_000_000 }],
  },
  {
    key: "weekend_uplift_bps",
    label: "Weekend rate",
    hint: "Added to each care day on a Saturday or Sunday. A care day's price is the plan's price shared over its care days.",
    group: "money",
    parts: [{ label: "Extra", kind: "percent", min: 0, max: 10_000 }],
  },
  {
    key: "holiday_uplift_bps",
    label: "Public holiday rate",
    hint: "Added to each care day on a public holiday, instead of the weekend rate. The holidays are listed under Public holidays.",
    group: "money",
    parts: [{ label: "Extra", kind: "percent", min: 0, max: 10_000 }],
  },
  {
    key: "special_needs_package_uplift_bps",
    label: "Special needs uplift on packages",
    hint: "Added to a package price when the care needs extra skill.",
    group: "money",
    parts: [{ label: "Uplift", kind: "percent", min: 0, max: 10_000 }],
  },
  {
    key: "placement_fees_kobo",
    label: "Custom placement fees",
    hint: "Per caregiver placed, paid once the family has chosen a caregiver. The urgent supplement is added when the caregiver starts within 7 days.",
    group: "money",
    parts: [
      { sub: "live_out", label: "Live-out", kind: "naira", min: 0, max: 500_000_000 },
      { sub: "live_in", label: "Live-in", kind: "naira", min: 0, max: 500_000_000 },
      { sub: "special_needs", label: "Special needs", kind: "naira", min: 0, max: 500_000_000 },
      { sub: "urgent", label: "Urgent supplement", kind: "naira", min: 0, max: 500_000_000 },
    ],
  },
  {
    key: "placement_guarantee_days",
    label: "Placement replacement guarantee",
    hint: "Days after the start date in which a placed caregiver is replaced free of charge. Change the terms of use too if you change this.",
    group: "money",
    parts: [{ label: "Days", kind: "int", unit: "days", min: 0, max: 365 }],
  },
  {
    key: "min_lead_time_hours",
    label: "Notice needed before care starts",
    hint: "How soon after booking the first visit can be, for everyday care.",
    group: "booking",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 0, max: 168 }],
  },
  {
    key: "review_lead_time_hours",
    label: "Notice needed for care the team reviews",
    hint: "Sensitive care and care packages, which the team reviews before matching. Custom quotes keep their agreed dates.",
    group: "booking",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 0, max: 336 }],
  },
  {
    key: "max_advance_days",
    label: "How far ahead families can book",
    hint: "The latest start date a family can choose.",
    group: "booking",
    parts: [{ label: "Days", kind: "int", unit: "days", min: 7, max: 365 }],
  },
  {
    key: "travel_buffer_minutes",
    label: "Gap between a caregiver's bookings",
    hint: "Time to travel between homes in different areas.",
    group: "booking",
    parts: [{ label: "Minutes", kind: "int", unit: "minutes", min: 0, max: 240 }],
  },
  {
    key: "offer_response_hours",
    label: "Time a caregiver has to answer an offer",
    hint: "If they decline or do not answer, the booking goes to the next caregiver on the family's list. Offers close sooner if care starts sooner.",
    group: "shift",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 1, max: 72 }],
  },
  {
    key: "admin_reserve_hours",
    label: "Time kept for the team before care starts",
    hint: "No offer to a caregiver runs into these last hours. If nobody has accepted by then, the team is alerted to find someone or refund.",
    group: "shift",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 1, max: 72 }],
  },
  {
    key: "check_in_early_minutes",
    label: "Earliest check-in before a visit",
    hint: "How early a caregiver can check in.",
    group: "shift",
    parts: [{ label: "Minutes", kind: "int", unit: "minutes", min: 0, max: 240 }],
  },
  {
    key: "check_in_distance_flag_m",
    label: "Check-in distance that gets flagged",
    hint: "A check-in further than this from the home is marked for a coordinator.",
    group: "shift",
    parts: [{ label: "Metres", kind: "int", unit: "metres", min: 50, max: 10_000 }],
  },
  {
    key: "review_window_hours",
    label: "Review window after the last visit",
    hint: "How long the family has to confirm or raise a problem.",
    group: "shift",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 1, max: 168 }],
  },
  {
    key: "payout_delay_hours",
    label: "Payout delay after the last visit",
    hint: "When a caregiver's payout becomes due.",
    group: "shift",
    parts: [{ label: "Hours", kind: "int", unit: "hours", min: 0, max: 168 }],
  },
  {
    key: "direct_match_count",
    label: "Caregivers shown when families book directly",
    hint: "Everyday care that needs no review goes straight to the family, who choose from this many of the best matches. 0 turns direct booking off and sends every request to the team (change the site wording too if you do).",
    group: "matching",
    parts: [{ label: "Caregivers", kind: "int", min: 0, max: 10 }],
  },
  {
    key: "shortlist_max_send",
    label: "Profiles sent to a family",
    hint: "The most caregivers shown on one shortlist.",
    group: "matching",
    parts: [{ label: "Profiles", kind: "int", min: 1, max: 3 }],
  },
  {
    key: "match_weights",
    label: "Match score weights",
    hint: "How much each factor counts when ranking caregivers. Only the proportions matter.",
    group: "matching",
    parts: [
      weight("experience", "Experience"),
      weight("distance", "Distance"),
      weight("rating", "Rating"),
      weight("completed", "Completed bookings"),
      weight("language", "Shared language"),
      weight("history", "Worked with the family before"),
    ],
  },
  {
    key: "reliability",
    label: "Reliability strikes",
    hint: "A caregiver with this many strikes in the period is suspended for review.",
    group: "matching",
    parts: [
      { sub: "strikes_to_suspend", label: "Strikes", kind: "int", min: 1, max: 10 },
      { sub: "window_days", label: "Over this many days", kind: "int", unit: "days", min: 7, max: 365 },
    ],
  },
  {
    key: "buyout_months_of_pay",
    label: "Direct hire fee",
    hint: "Months of the caregiver's pay charged if a family hires them directly.",
    group: "matching",
    parts: [{ label: "Months", kind: "int", unit: "months", min: 0, max: 12 }],
  },
  {
    key: "coordinator_phone",
    label: "Coordinator phone",
    hint: "Shown to caregivers and families for help on the day. Leave empty to hide it.",
    group: "contact",
    parts: [
      { label: "Phone", kind: "text", pattern: /^(\+?[0-9]{7,15})?$/, patternMessage: "A phone number like +2348012345678, or empty" },
    ],
  },
  {
    key: "emergency_number",
    label: "Emergency number",
    hint: "Shown next to the emergency button.",
    group: "contact",
    parts: [{ label: "Number", kind: "text", pattern: /^[0-9]{2,6}$/, patternMessage: "Digits only, for example 112" }],
  },
  {
    key: "app_base_url",
    label: "Site address in emails",
    hint: "Links in notifications start with this.",
    group: "contact",
    parts: [
      {
        label: "Address",
        kind: "text",
        pattern: /^https:\/\/[a-z0-9.-]+$/,
        patternMessage: "An https address with no path, for example https://www.lovingkeepers.com",
      },
    ],
  },
  {
    key: "document_max_bytes",
    label: "Largest document upload",
    hint: "For caregiver identity and certificate files.",
    group: "records",
    parts: [{ label: "Size", kind: "mb", unit: "MB", min: 1_048_576, max: 20_971_520 }],
  },
  {
    key: "signed_url_ttl_seconds",
    label: "Document link lifetime",
    hint: "How long a link to a private document works.",
    group: "records",
    parts: [{ label: "Seconds", kind: "int", unit: "seconds", min: 60, max: 600 }],
  },
  {
    key: "agreement_version",
    label: "Caregiver agreement version",
    hint: "Change it when the agreement text changes, so caregivers sign again.",
    group: "records",
    parts: [{ label: "Version", kind: "text", pattern: /^.{3,}$/, patternMessage: "A version label, for example 2026-12-v2" }],
  },
  {
    key: "consent_wording_version",
    label: "Care consent version",
    hint: "Change it when the consent wording changes.",
    group: "records",
    parts: [{ label: "Version", kind: "text", pattern: /^.{3,}$/, patternMessage: "A version label, for example 2026-12-v2" }],
  },
]

export const EDITABLE_KEYS = new Set([...SETTING_DEFS.map((d) => d.key), "cancellation_rules"])

export function partId(key: string, part: Part) {
  return part.sub ? `${key}.${part.sub}` : key
}

function trimNumber(n: number) {
  return String(Number(n.toFixed(2)))
}

/** Stored value to what goes in the input. */
export function toDisplay(kind: Kind, stored: unknown): string {
  if (stored === null || stored === undefined) return ""
  if (kind === "text") return String(stored)
  const n = Number(stored)
  if (!Number.isFinite(n)) return ""
  if (kind === "percent" || kind === "naira") return trimNumber(n / 100)
  if (kind === "mb") return trimNumber(n / 1_048_576)
  return String(n)
}

function display(kind: Kind, stored: number) {
  if (kind === "percent") return `${trimNumber(stored / 100)}%`
  if (kind === "naira") return `₦${(stored / 100).toLocaleString("en-NG")}`
  if (kind === "mb") return `${trimNumber(stored / 1_048_576)} MB`
  return String(stored)
}

export function rangeMessage(part: Part) {
  const unit = part.kind === "int" && part.unit ? ` ${part.unit}` : ""
  return `Between ${display(part.kind, part.min ?? 0)} and ${display(part.kind, part.max ?? 0)}${unit}`
}

/** A typed number with at most two decimals, scaled to whole stored units. Null if it is not one. */
function scaled(input: string, factor: number, decimals: number): number | null {
  const s = input.replace(/[₦,%\s]/g, "")
  const re = decimals === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`)
  if (!re.test(s)) return null
  const [whole, frac = ""] = s.split(".")
  if (factor === 100) {
    const v = Number(whole) * 100 + Number(frac.padEnd(2, "0"))
    return Number.isSafeInteger(v) ? v : null
  }
  return Math.round(Number(s) * factor)
}

/** What was typed to the stored value, or the message to show next to the field. */
export function fromDisplay(part: Part, input: string): { ok: true; value: number | string } | { ok: false; message: string } {
  const raw = input.trim()
  if (part.kind === "text") {
    if (part.pattern && !part.pattern.test(raw)) return { ok: false, message: part.patternMessage ?? "Check this value" }
    return { ok: true, value: raw }
  }
  if (raw === "") return { ok: false, message: "Enter a number" }
  const value =
    part.kind === "percent" || part.kind === "naira"
      ? scaled(raw, 100, 2)
      : part.kind === "mb"
        ? scaled(raw, 1_048_576, 2)
        : scaled(raw, 1, 0)
  if (value === null)
    return { ok: false, message: part.kind === "int" ? "Enter a whole number" : "Enter a number with at most two decimals" }
  if ((part.min !== undefined && value < part.min) || (part.max !== undefined && value > part.max))
    return { ok: false, message: rangeMessage(part) }
  return { ok: true, value }
}

/**
 * Builds the value to store from the typed inputs (keyed by partId). Object settings are merged into the
 * current value so keys this editor does not know about are kept.
 */
export function buildSetting(
  def: SettingDef,
  inputs: Record<string, string>,
  current: unknown,
): { ok: true; value: unknown } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  const values: Record<string, number | string> = {}
  for (const part of def.parts) {
    const id = partId(def.key, part)
    const res = fromDisplay(part, inputs[id] ?? "")
    if (res.ok) values[part.sub ?? ""] = res.value
    else errors[id] = res.message
  }
  if (Object.keys(errors).length) return { ok: false, errors }
  if (def.parts.length === 1 && !def.parts[0].sub) return { ok: true, value: values[""] }
  const base = current && typeof current === "object" && !Array.isArray(current) ? (current as Record<string, unknown>) : {}
  return { ok: true, value: { ...base, ...values } }
}

// ---------------------------------------------------------------------------
// Cancellation rules
// ---------------------------------------------------------------------------
export type CancellationRule = { min_hours_before: number; caregiver_share_bps: number }
export type CancellationRules = { family: CancellationRule[]; caregiver?: { refund_bps: number; strikes: number } }
export type RuleInput = { hours: string; share: string }

/** Rows as typed (hours before, caregiver's share in percent) to stored rules, checked the way the database checks them. */
export function buildCancellationRules(
  rows: RuleInput[],
  current: unknown,
): { ok: true; value: CancellationRules } | { ok: false; errors: Record<string, string>; message?: string } {
  const errors: Record<string, string> = {}
  const rules: CancellationRule[] = []
  rows.forEach((r, i) => {
    const hours = fromDisplay({ label: "Hours", kind: "int", min: 0, max: 720, unit: "hours" }, r.hours)
    const share = fromDisplay({ label: "Share", kind: "percent", min: 0, max: 10_000 }, r.share)
    if (!hours.ok) errors[`rule.${i}.hours`] = hours.message
    if (!share.ok) errors[`rule.${i}.share`] = share.message
    if (hours.ok && share.ok) rules.push({ min_hours_before: Number(hours.value), caregiver_share_bps: Number(share.value) })
  })
  if (!rows.length) return { ok: false, errors, message: "Add at least one rule" }
  if (Object.keys(errors).length) return { ok: false, errors }
  const sorted = rules.toSorted((a, b) => b.min_hours_before - a.min_hours_before)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].min_hours_before === sorted[i - 1].min_hours_before)
      return { ok: false, errors, message: "Two rules have the same number of hours" }
    if (sorted[i].caregiver_share_bps < sorted[i - 1].caregiver_share_bps)
      return { ok: false, errors, message: "A later cancellation cannot give the caregiver less than an earlier one" }
  }
  if (sorted.at(-1)?.min_hours_before !== 0)
    return { ok: false, errors, message: "Include a rule for 0 hours (late cancellations and no-shows)" }
  const base = current && typeof current === "object" && !Array.isArray(current) ? (current as CancellationRules) : { family: [] }
  return { ok: true, value: { ...base, family: sorted } }
}
