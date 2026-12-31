// The custom placement fee (decided 31 December 2026): a fixed fee per caregiver placed, by kind, plus an
// urgent supplement; paid in full once the family has chosen a caregiver; replaced free within the
// guarantee period; no cash refund once someone is placed. The database computes the charged amount.

export const PLACEMENT_FEE_KINDS = ["live_out", "live_in", "special_needs"] as const
export type PlacementFeeKind = (typeof PLACEMENT_FEE_KINDS)[number]

export const PLACEMENT_FEE_KIND_LABEL: Record<PlacementFeeKind, string> = {
  live_out: "Live-out placement",
  live_in: "Live-in placement",
  special_needs: "Special-needs placement",
}

export type PlacementFees = Record<PlacementFeeKind | "urgent", number>

/** As first set: ₦150,000, ₦200,000, ₦250,000, plus ₦50,000 to start within 7 days. */
export const DEFAULT_PLACEMENT_FEES: PlacementFees = { live_out: 15_000_000, live_in: 20_000_000, special_needs: 25_000_000, urgent: 5_000_000 }

export function isPlacementFeeKind(v: unknown): v is PlacementFeeKind {
  return typeof v === "string" && (PLACEMENT_FEE_KINDS as readonly string[]).includes(v)
}

/** The fee in kobo: (kind + urgent supplement) for each caregiver placed. */
export function placementFee(fees: PlacementFees, kind: PlacementFeeKind, urgent: boolean, caregivers: number) {
  const each = fees[kind] + (urgent ? fees.urgent : 0)
  return each * Math.max(1, Math.floor(caregivers))
}

/** Settings value to fees, falling back to the defaults for anything missing or malformed. */
export function readPlacementFees(value: unknown): PlacementFees {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
  const pick = (k: keyof PlacementFees) => (Number.isSafeInteger(v[k]) && (v[k] as number) >= 0 ? (v[k] as number) : DEFAULT_PLACEMENT_FEES[k])
  return { live_out: pick("live_out"), live_in: pick("live_in"), special_needs: pick("special_needs"), urgent: pick("urgent") }
}

/** The terms the family agrees to before paying. */
export function placementTerms(guaranteeDays: number) {
  return [
    "The placement fee is paid in full once you have chosen your caregiver, before they start.",
    `If the caregiver leaves or is not suitable within ${guaranteeDays} days of their start date, we find you a replacement at no extra charge.`,
    "The fee is not refunded in cash once a caregiver has been placed.",
    "You employ the caregiver directly and pay their salary yourself. The placement fee is only for finding, checking and matching them, and for our follow-up.",
  ]
}
