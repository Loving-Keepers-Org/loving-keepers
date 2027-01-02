import type { Metadata } from "next"
import { WaitlistEntryForm } from "@/components/admin/waitlist-controls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { parseWaitlistFilters, WAITLIST_CERTS, WAITLIST_STATUS } from "@/lib/admin/waitlist"
import { loadWaitlist } from "@/lib/admin/waitlist-query"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { Pager } from "@/components/admin/pager"
import { paging } from "@/lib/admin/paging"
import { createClient } from "@/lib/supabase/server"
import { AVAILABILITY, CERTIFICATES, CERT_ANSWER_SHORT, EXPERIENCE, type CertAnswer } from "@/lib/validation/waitlist"

export const metadata: Metadata = { title: "Caregiver waitlist | Loving Keepers admin" }

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const sp = await searchParams
  const f = parseWaitlistFilters(sp)
  const pg = paging(sp.page)

  const supabase = await createClient()
  const [{ data: rows, error, count: matching }, { data: services }, { data: all }] = await Promise.all([
    loadWaitlist(f, pg),
    supabase.from("services").select("code, name").order("sort_order"),
    supabase.from("caregiver_waitlist").select("state, status").limit(10000),
  ])
  const serviceName = new Map((services ?? []).map((s) => [s.code, s.name]))
  const total = all?.length ?? 0
  const fresh = all?.filter((r) => r.status === "new").length ?? 0
  const byState = Object.entries(
    (all ?? []).reduce<Record<string, number>>((acc, r) => ((acc[r.state] = (acc[r.state] ?? 0) + 1), acc), {}),
  ).sort((a, b) => b[1] - a[1])
  const exportHref = `/admin/waitlist/export?${new URLSearchParams(Object.entries(f).filter(([, v]) => v && v !== "all") as [string, string][])}`

  return (
    <>
      <h1 className="text-3xl">Caregiver waitlist</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        People who joined at /join before applications open. Contact them when you are ready for their area, then mark them invited.
      </p>

      <section aria-label="Summary" className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-card p-5">
          <p className="text-3xl font-bold">{total}</p>
          <p>on the waitlist</p>
        </div>
        <div className="rounded-xl bg-card p-5">
          <p className="text-3xl font-bold">{fresh}</p>
          <p>not contacted yet</p>
        </div>
        <div className="rounded-xl bg-card p-5">
          <p className="font-bold">Top states</p>
          <p className="text-muted-foreground">
            {byState.length ? byState.slice(0, 4).map(([s, n]) => `${s} ${n}`).join(", ") : "None yet"}
          </p>
        </div>
      </section>

      <form method="get" className="mt-6 grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <div className="float-field" data-float="auto">
          <Label htmlFor="q" className="float-label">Search</Label>
          <Input id="q" name="q" defaultValue={f.q} placeholder="Name, area or phone" />
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="status" className="float-label">Status</Label>
          <Select id="status" name="status" defaultValue={f.status}>
            <option value="all">Any status</option>
            {Object.entries(WAITLIST_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="state" className="float-label">State</Label>
          <Select id="state" name="state" defaultValue={f.state}>
            <option value="">Any state</option>
            {NIGERIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="service" className="float-label">Care</Label>
          <Select id="service" name="service" defaultValue={f.service}>
            <option value="">Any care</option>
            {(services ?? []).map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="certs" className="float-label">Certificates</Label>
          <Select id="certs" name="certs" defaultValue={f.certs}>
            {Object.entries(WAITLIST_CERTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>

      <p className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-muted-foreground">
          {rows?.length ?? 0} {rows?.length === 1 ? "person" : "people"} shown
        </span>
        <a href={exportHref} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Download as a spreadsheet (CSV)
        </a>
      </p>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The waitlist could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">{total ? "Nobody matches." : "Nobody has joined yet. Share /join to start."}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {rows.map((r) => {
            const digits = r.phone.replace(/\D/g, "")
            return (
              <li key={r.id} className="rounded-xl bg-card p-5 ring-1 ring-border">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className="text-lg font-bold">{r.full_name}</h2>
                  <span className="text-base text-muted-foreground">
                    Joined {lagosDateTime(r.created_at)}
                    {r.source ? ` · from ${r.source}` : ""}
                  </span>
                </div>
                <p className="mt-1">
                  {r.area}, {r.state} · {EXPERIENCE[r.experience as keyof typeof EXPERIENCE] ?? r.experience} experience
                </p>
                <p className="mt-1 text-muted-foreground">
                  {r.services.map((s) => serviceName.get(s) ?? s).join(", ")} ·{" "}
                  {r.availability.map((a) => AVAILABILITY[a as keyof typeof AVAILABILITY] ?? a).join(", ")}
                </p>
                <p className="mt-1">
                  {CERTIFICATES.map((c) => `${c.short}: ${r[c.column] ? CERT_ANSWER_SHORT[r[c.column] as CertAnswer] : "Not asked"}`).join(" · ")}
                </p>
                {r.note && <p className="mt-2 whitespace-pre-wrap">&ldquo;{r.note}&rdquo;</p>}
                <p className="mt-2 flex flex-wrap gap-x-5">
                  <a href={`tel:${r.phone}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    Call {r.phone}
                  </a>
                  {r.whatsapp && (
                    <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
                      WhatsApp
                    </a>
                  )}
                  {r.email && (
                    <a href={`mailto:${r.email}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                      {r.email}
                    </a>
                  )}
                </p>
                <WaitlistEntryForm id={r.id} status={r.status} staffNote={r.staff_note} />
              </li>
            )
          })}
        </ul>
      )}
      <Pager path="/admin/waitlist" params={Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v && v !== "all" ? String(v) : null]))} page={pg.page} size={pg.size} total={matching ?? 0} noun="people" />
    </>
  )
}
