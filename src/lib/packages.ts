/** Care is sold by the day, week or month. Shift packages are shown as daily care. */
export type PackageKind = "shift" | "weekly" | "monthly"

export const PACKAGE_KINDS = ["shift", "weekly", "monthly"] as const satisfies readonly PackageKind[]

export const PACKAGE_KIND_LABEL: Record<PackageKind, string> = { shift: "Daily", weekly: "Weekly", monthly: "Monthly" }

/** "a day", "a week" or "a month", after a price. */
export const PACKAGE_PER: Record<PackageKind, string> = { shift: "a day", weekly: "a week", monthly: "a month" }
