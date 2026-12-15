// Independent Service Provider Agreement, by version. The accepted version is stored with the
// caregiver (agreement_version) and in consents. Numbers come from settings, never from this file.
//
// 2026-12-v1 is a plain-language draft of the PRD's terms. Replace it with the lawyer's final text
// (and bump settings.agreement_version) before any caregiver is approved for real bookings.

export type AgreementTerms = {
  commissionShortPercent: number
  commissionMonthlyPercent: number
  payoutDelayHours: number
  lateCancelSharePercent: number
  veryLateCancelSharePercent: number
  strikesToSuspend: number
  strikeWindowDays: number
}

export const AGREEMENTS: Record<string, { draft: boolean; sections: (t: AgreementTerms) => { heading: string; body: string[] }[] }> = {
  "2026-12-v1": {
    draft: true,
    sections: (t) => [
      {
        heading: "You work for yourself",
        body: [
          "You are an independent caregiver, not an employee of Loving Keepers. You choose which offers to accept.",
          "Loving Keepers introduces you to families, takes their payment, supports both sides and pays you.",
        ],
      },
      {
        heading: "What you are paid",
        body: [
          `Loving Keepers keeps ${t.commissionShortPercent}% of the service amount for hourly, shift and weekly bookings, and ${t.commissionMonthlyPercent}% for monthly packages. You receive the rest.`,
          "Families pay a separate payment and protection fee. Nothing is taken from you for it, and registering is free.",
          `Your pay is released ${t.payoutDelayHours} hours after you check out, unless the family raises an issue. If they do, only the amount in dispute is held while a coordinator decides.`,
        ],
      },
      {
        heading: "Cancellations and reliability",
        body: [
          `If a family cancels 5 to 24 hours before the start, you receive ${t.lateCancelSharePercent}% of the service amount. If they cancel under 5 hours before, or are not there, you receive ${t.veryLateCancelSharePercent}%.`,
          `If you cancel or do not arrive, you get a reliability strike. ${t.strikesToSuspend} strikes in ${t.strikeWindowDays} days pause your account until a coordinator reviews it.`,
        ],
      },
      {
        heading: "How you work",
        body: [
          "Check in when you arrive and check out when you leave, in the app, for every shift.",
          "Any change to hours, duties or price is made in the app and paid for before the extra work happens.",
          "You do not take payment from families directly or arrange work with them outside Loving Keepers.",
          "Loving Keepers services are non-clinical. Do not give injections, manage medicines beyond reminders, or do anything that needs a licensed professional.",
          "Keep everything you learn about a family private. Use the emergency button in the app if anyone is in danger.",
        ],
      },
    ],
  },
}
