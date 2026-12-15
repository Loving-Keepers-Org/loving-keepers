export type Role = "family" | "caregiver" | "coordinator" | "admin"

export const STAFF_ROLES: readonly Role[] = ["coordinator", "admin"]

export function isStaff(role: Role): boolean {
  return STAFF_ROLES.includes(role)
}

/** Each role has one home. Coordinators and admins share the admin console. */
export function homeFor(role: Role): "/family" | "/caregiver" | "/admin" {
  if (role === "caregiver") return "/caregiver"
  if (isStaff(role)) return "/admin"
  return "/family"
}

export const ROLE_LABEL: Record<Role, string> = {
  family: "family",
  caregiver: "caregiver",
  coordinator: "staff",
  admin: "staff",
}

/** Only same-site paths are followed after sign-in, never another domain. */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string") return null
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null
  return next
}
