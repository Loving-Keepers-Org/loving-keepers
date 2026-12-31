// Caregiver pipeline labels and moves. The database (move_caregiver_stage) enforces the same rules;
// this file only decides which buttons to show.

export type Stage = "applied" | "checks" | "interview" | "approved" | "suspended" | "rejected"

export const STAGES: { key: Stage; label: string; description: string }[] = [
  { key: "applied", label: "Applied", description: "Sent and waiting for a coordinator" },
  { key: "checks", label: "Checks", description: "ID, address and references being checked" },
  { key: "interview", label: "Interview", description: "Interview and practical assessment" },
  { key: "approved", label: "Approved", description: "Can receive offers for approved services" },
  { key: "suspended", label: "Suspended", description: "On hold until reviewed" },
  { key: "rejected", label: "Rejected", description: "Not taken forward" },
]

export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.key, s.label])) as Record<Stage, string>

/** Allowed moves from each stage, forward move first. */
export const MOVES: Record<Stage, Stage[]> = {
  applied: ["checks", "rejected"],
  checks: ["interview", "applied", "rejected"],
  interview: ["approved", "checks", "rejected"],
  approved: ["suspended"],
  suspended: ["approved", "rejected"],
  rejected: [],
}

export const MOVE_LABEL: Record<Stage, string> = {
  applied: "Send back to Applied",
  checks: "Start checks",
  interview: "Move to interview",
  approved: "Approve caregiver",
  suspended: "Suspend",
  rejected: "Reject application",
}

export function needsReason(to: Stage): boolean {
  return to === "rejected" || to === "suspended"
}

export function isForward(from: Stage, to: Stage): boolean {
  return MOVES[from][0] === to && to !== "rejected" && to !== "suspended"
}

export const CHECKLIST_LABEL: Record<string, string> = {
  id_document_verified: "ID document checked and verified",
  caregiver_certificate_verified: "Caregiver certificate checked and verified",
  bls_certificate_verified: "Basic Life Support certificate checked and verified",
  id_check: "ID check passed (verification provider)",
  address_check: "Address check passed",
  reference_check: "References called and passed",
  interview: "Interview passed",
  practical: "Practical assessment passed",
  service_approved: "At least one service approved",
}

export const CHECK_TYPES = [
  ["id", "ID check"],
  ["address", "Address check"],
  ["reference", "Reference check"],
  ["guarantor", "Guarantor check"],
  ["interview", "Interview"],
  ["practical", "Practical assessment"],
] as const

export const CHECK_LABEL = Object.fromEntries(CHECK_TYPES) as Record<(typeof CHECK_TYPES)[number][0], string>
