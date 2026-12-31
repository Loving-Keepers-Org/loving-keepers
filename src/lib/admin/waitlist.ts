// Shared by the waitlist page and its CSV export.

export const WAITLIST_STATUS = { new: "New", contacted: "Contacted", invited: "Invited to apply", not_suitable: "Not suitable" } as const
export type WaitlistStatus = keyof typeof WAITLIST_STATUS

/** Certificate filter: everyone, those with all three, or those with or willing to get all three. */
export const WAITLIST_CERTS = { all: "Any", has: "Has all three certificates", ready: "Has or will get all three" } as const
export type WaitlistCerts = keyof typeof WAITLIST_CERTS

export type WaitlistFilters = { status: WaitlistStatus | "all"; state: string; service: string; q: string; certs: WaitlistCerts }

export function parseWaitlistFilters(sp: Record<string, string | undefined>): WaitlistFilters {
  return {
    status: sp.status && (sp.status === "all" || sp.status in WAITLIST_STATUS) ? (sp.status as WaitlistFilters["status"]) : "all",
    state: (sp.state ?? "").slice(0, 60),
    service: /^[a-z_]{2,40}$/.test(sp.service ?? "") ? sp.service! : "",
    q: (sp.q ?? "").trim().slice(0, 80),
    certs: sp.certs && sp.certs in WAITLIST_CERTS ? (sp.certs as WaitlistCerts) : "all",
  }
}

/** One CSV cell: quoted, with formula characters neutralised so spreadsheets don't run them. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : Array.isArray(value) ? value.join("; ") : String(value)
  // A plain number such as +2348031234567 is safe; anything else starting like a formula is not.
  if (/^[=@\t\r]/.test(s) || /^[+-](?!\d+$)/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
