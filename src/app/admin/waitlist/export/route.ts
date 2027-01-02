import { requireArea } from "@/lib/auth/session"
import { csvCell, parseWaitlistFilters, WAITLIST_STATUS } from "@/lib/admin/waitlist"
import { loadWaitlist } from "@/lib/admin/waitlist-query"
import { CERTIFICATES, CERT_ANSWER_SHORT, EXPERIENCE, type CertAnswer } from "@/lib/validation/waitlist"

// The caregiver waitlist as a spreadsheet (CSV), with the same filters as the page. Staff only.
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const access = await requireArea("admin")
  if (!access.allowed) return new Response("Staff only", { status: 403 })
  const f = parseWaitlistFilters(Object.fromEntries(new URL(request.url).searchParams))
  const { data, error } = await loadWaitlist(f, { from: 0, to: 9999 })
  if (error) return new Response("The waitlist could not be loaded.", { status: 500 })

  const head = ["Joined", "Name", "Phone", "WhatsApp", "Email", "State", "Town or area", "Services", "Experience", "Availability", ...CERTIFICATES.map((c) => c.label), "Note", "Source", "Status", "Staff note"]
  const rows = (data ?? []).map((r) => [
    r.created_at.slice(0, 10),
    r.full_name,
    r.phone,
    r.whatsapp ? "Yes" : "No",
    r.email,
    r.state,
    r.area,
    r.services,
    EXPERIENCE[r.experience as keyof typeof EXPERIENCE] ?? r.experience,
    r.availability,
    ...CERTIFICATES.map((c) => (r[c.column] ? CERT_ANSWER_SHORT[r[c.column] as CertAnswer] : "Not asked")),
    r.note,
    r.source,
    WAITLIST_STATUS[r.status],
    r.staff_note,
  ])
  const csv = [head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="caregiver-waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}
