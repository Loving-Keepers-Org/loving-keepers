// Labels and list filters for the issues and incidents log.
export const ISSUE_TYPE_LABEL = {
  emergency: "Emergency",
  incident: "Incident",
  complaint: "Complaint",
  dispute: "Payment dispute",
} as const
export const ISSUE_STATUS_LABEL = { open: "Open", investigating: "Being investigated", resolved: "Resolved", closed: "Closed" } as const
export const ISSUE_SEVERITY_LABEL = { low: "Low", medium: "Medium", high: "High", critical: "Critical" } as const

export type IssueType = keyof typeof ISSUE_TYPE_LABEL
export type IssueStatus = keyof typeof ISSUE_STATUS_LABEL
export type IssueSeverity = keyof typeof ISSUE_SEVERITY_LABEL

export type IssueFilters = {
  state: "open" | "closed" | "all"
  type: IssueType | null
  severity: IssueSeverity | null
  owner: "me" | "none" | null
}

function pick<T extends string>(raw: string | undefined, allowed: readonly T[]): T | null {
  return allowed.includes(raw as T) ? (raw as T) : null
}

/** Query string to filters; anything unknown is ignored. */
export function parseIssueFilters(q: Record<string, string | undefined>): IssueFilters {
  return {
    state: pick(q.state, ["open", "closed", "all"] as const) ?? "open",
    type: pick(q.type, Object.keys(ISSUE_TYPE_LABEL) as IssueType[]),
    severity: pick(q.severity, Object.keys(ISSUE_SEVERITY_LABEL) as IssueSeverity[]),
    owner: pick(q.owner, ["me", "none"] as const),
  }
}

export const STATES_FOR: Record<IssueFilters["state"], IssueStatus[]> = {
  open: ["open", "investigating"],
  closed: ["resolved", "closed"],
  all: ["open", "investigating", "resolved", "closed"],
}
