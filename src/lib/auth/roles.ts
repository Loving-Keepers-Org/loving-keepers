export type Role = "family" | "caregiver" | "coordinator" | "admin"

// Every staff member is an admin. "coordinator" is an old role nobody can be given (migration 20261231000020).
export const STAFF_ROLES: readonly Role[] = ["admin"]

export function isStaff(role: Role): boolean {
  return STAFF_ROLES.includes(role)
}

/** Each role has one home. Admins use the admin console. */
export function homeFor(role: Role): "/account" | "/caregiver" | "/admin" {
  if (role === "caregiver") return "/caregiver"
  if (isStaff(role)) return "/admin"
  return "/account"
}

export const ROLE_LABEL: Record<Role, string> = {
  family: "customer",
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
