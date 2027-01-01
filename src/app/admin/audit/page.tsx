import type { Metadata } from "next"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { DateFilter } from "@/components/ui/pickers"
import { Select } from "@/components/ui/select"
import {
  ENTITY_GROUPS,
  ENTITY_LABEL,
  changes,
  entitiesFor,
  entityHref,
  lagosDayStart,
  parseAuditFilters,
  type AuditFilters,
} from "@/lib/admin/audit"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Audit log | Loving Keepers admin" }

const PAGE = 50
const ACTION = { insert: "added", update: "changed", delete: "removed", export: "exported the data of", anonymise: "removed the details of" } as Record<string, string>

function pageHref(f: AuditFilters, page: number) {
  const q = new URLSearchParams()
  if (f.entity) q.set("entity", f.entity)
  if (f.actor) q.set("actor", f.actor)
  if (f.from) q.set("from", f.from)
  if (f.to) q.set("to", f.to)
  if (page > 1) q.set("page", String(page))
  const s = q.toString()
  return `/admin/audit${s ? `?${s}` : ""}`
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") {
    return (
      <>
        <h1 className="text-3xl">Audit log</h1>
        <p className="mt-4">Only admins can read the audit log.</p>
      </>
    )
  }
  const f = parseAuditFilters(await searchParams)
  const supabase = await createClient()

  let query = supabase
    .from("audit_log")
    .select("id, action, entity, entity_id, before, after, created_at, actor:profiles!audit_log_actor_id_fkey(full_name, role)", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range((f.page - 1) * PAGE, f.page * PAGE - 1)
  const entities = entitiesFor(f.entity)
  if (entities) query = query.in("entity", entities)
  if (f.actor === "system") query = query.is("actor_id", null)
  else if (f.actor) query = query.eq("actor_id", f.actor)
  if (f.from) query = query.gte("created_at", lagosDayStart(f.from))
  if (f.to) query = query.lt("created_at", lagosDayStart(f.to, 1))

  const [{ data: rows, count, error }, { data: staff }] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name").eq("role", "admin").order("full_name"),
  ])
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE))

  return (
    <>
      <h1 className="text-3xl">Audit log</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Every change to people, money, bookings and settings, with who made it. Entries cannot be edited or removed.
      </p>

      <form method="get" className="mt-6 grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div className="float-field" data-float="auto">
          <Label htmlFor="entity" className="float-label">What</Label>
          <Select id="entity" name="entity" defaultValue={f.entity ?? ""}>
            <option value="">Everything</option>
            {ENTITY_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                <option value={g.label}>All {g.label.toLowerCase()}</option>
                {g.entities.map((e) => (
                  <option key={e} value={e}>
                    {ENTITY_LABEL[e]}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="actor" className="float-label">Who</Label>
          <Select id="actor" name="actor" defaultValue={f.actor ?? ""}>
            <option value="">Anyone</option>
            <option value="system">The system (payments, schedules)</option>
            {(staff ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name || "Staff member"}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="from" className="float-label">From</Label>
          <DateFilter id="from" name="from" defaultValue={f.from ?? ""} min="2026-01-01" max={new Date().toISOString().slice(0, 10)} />
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="to" className="float-label">To</Label>
          <DateFilter id="to" name="to" defaultValue={f.to ?? ""} min="2026-01-01" max={new Date().toISOString().slice(0, 10)} />
        </div>
        <Button type="submit" variant="outline">
          Show entries
        </Button>
      </form>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The log could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">No entries match.</p>
      ) : (
        <>
          <p className="mt-6" role="status">
            {count} {count === 1 ? "entry" : "entries"}
            {pages > 1 ? `, page ${f.page} of ${pages}` : ""}
          </p>
          <ol className="mt-4 flex flex-col gap-3">
            {rows.map((r) => {
              const diff = changes(r.before, r.after)
              const href = entityHref(r.entity, r.entity_id, r.after ?? r.before)
              const label = ENTITY_LABEL[r.entity] ?? r.entity
              const settingKey = r.entity === "settings" ? ((r.after ?? r.before) as { key?: string } | null)?.key : null
              return (
                <li key={r.id} className="rounded-xl bg-card p-5">
                  <p>
                    <span className="font-bold">{r.actor?.full_name ?? (r.actor ? "Someone" : "The system")}</span>
                    {r.actor?.role ? ` (${r.actor.role})` : ""} {ACTION[r.action] ?? r.action}{" "}
                    {href ? (
                      <Link href={href} className="underline underline-offset-4">
                        {label.toLowerCase()}
                        {settingKey ? ` ${settingKey.replaceAll("_", " ")}` : ""}
                      </Link>
                    ) : (
                      label.toLowerCase()
                    )}
                  </p>
                  <p className="text-base text-muted-foreground">{lagosDateTime(r.created_at)}</p>
                  {diff.length > 0 && (
                    <table className="mt-3 w-full table-fixed text-left text-base break-words">
                      <thead>
                        <tr className="border-b border-line">
                          <th scope="col" className="w-1/4 py-1 pr-3">
                            Field
                          </th>
                          <th scope="col" className="py-1 pr-3">
                            Before
                          </th>
                          <th scope="col" className="py-1">
                            After
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {diff.slice(0, 12).map((c) => (
                          <tr key={c.field} className="border-b border-line align-top">
                            <td className="py-1 pr-3 break-words">{c.field}</td>
                            <td className="py-1 pr-3 break-all">{c.before}</td>
                            <td className="py-1 break-all">{c.after}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {diff.length > 12 && <p className="mt-2 text-base text-muted-foreground">and {diff.length - 12} more fields</p>}
                </li>
              )
            })}
          </ol>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex flex-wrap gap-4">
              {f.page > 1 && (
                <Link href={pageHref(f, f.page - 1)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Newer entries
                </Link>
              )}
              {f.page < pages && (
                <Link href={pageHref(f, f.page + 1)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  Older entries
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </>
  )
}
