import type { Metadata } from "next"
import { Pager, ListSearch } from "@/components/admin/pager"
import { Badge, Row, RowHead, RowList, StatusTabs } from "@/components/admin/list-ui"
import { paging } from "@/lib/admin/paging"
import { requireArea } from "@/lib/auth/session"
import { lagosDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "People and data requests | Loving Keepers admin" }

const ROLE = { family: "Customer", caregiver: "Caregiver", coordinator: "Coordinator", admin: "Admin" } as const
const TABS = [
  { key: "all", label: "Everyone", roles: null },
  { key: "family", label: "Customers", roles: ["family"] },
  { key: "caregiver", label: "Caregivers", roles: ["caregiver"] },
  { key: "staff", label: "Team", roles: ["coordinator", "admin"] },
] as const
type Role = keyof typeof ROLE

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; page?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") {
    return (
      <>
        <h1 className="text-3xl">People and data requests</h1>
        <p className="mt-4">Only admins handle data requests.</p>
      </>
    )
  }
  const sp = await searchParams
  const q = (sp.q ?? "").trim().slice(0, 80)
  const tab = TABS.find((t) => t.key === sp.role) ?? TABS[0]
  const pg = paging(sp.page)
  const supabase = await createClient()
  // PostgREST "or" filter: strip characters that have meaning in it.
  const term = q.replace(/[,()*%\\]/g, " ").trim()
  const search = <T extends { or: (f: string) => T }>(query: T): T => (term.length >= 2 ? query.or(`full_name.ilike.*${term}*,email.ilike.*${term}*,phone.ilike.*${term}*`) : query)
  const inTab = <T extends { in: (c: string, v: readonly string[]) => T }>(query: T, roles: readonly Role[] | null): T => (roles ? query.in("role", roles) : query)

  const [{ data: rows, error, count: total }, ...counts] = await Promise.all([
    search(inTab(supabase.from("profiles").select("id, full_name, email, phone, role, status, created_at", { count: "exact" }), tab.roles))
      .order("created_at", { ascending: false })
      .order("id")
      .range(pg.from, pg.to),
    ...TABS.map((t) => search(inTab(supabase.from("profiles").select("id", { count: "exact", head: true }), t.roles))),
  ])
  const params = { q: q || null, role: tab.key === "all" ? null : tab.key }

  return (
    <>
      <h1 className="text-3xl">People and data requests</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Everyone with an account. When someone asks for a copy of their data or for it to be removed, find them here. Check who they are first, for example by replying to the email address on their account.
      </p>
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs label="Role" tabs={TABS.map((t, i) => ({ href: `/admin/people?${new URLSearchParams(Object.entries({ ...params, role: t.key === "all" ? null : t.key }).filter((e): e is [string, string] => !!e[1])).toString()}`, label: t.label, count: counts[i].count ?? 0, current: t.key === tab.key }))} />
        <ListSearch path="/admin/people" params={params} value={q} label="Find by name, email or phone" placeholder="Name, email or phone" />
      </div>
      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">The list could not be loaded. Refresh the page.</p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">{q ? "Nobody matches." : pg.page > 1 ? "This page is past the end of the list." : "Nobody here yet."}</p>
      ) : (
        <div className="mt-6">
          <RowHead cols={COLS}>
            <span>Name</span>
            <span>Role</span>
            <span>Contact</span>
            <span className="text-right">Joined</span>
          </RowHead>
          <RowList>
            {rows.map((p) => (
              <Row key={p.id} href={`/admin/people/${p.id}`} cols={COLS}>
                <span className="min-w-0 font-bold">{p.full_name || "No name"}</span>
                <span className="flex flex-wrap gap-2">
                  <Badge tone={p.role === "family" ? "info" : p.role === "caregiver" ? "ok" : "warn"}>{ROLE[p.role]}</Badge>
                  {p.status !== "active" && <Badge tone={p.status === "suspended" ? "urgent" : "quiet"}>{p.status === "suspended" ? "Paused" : "Details removed"}</Badge>}
                </span>
                <span className="min-w-0 break-all text-muted-foreground">{[p.email, p.phone].filter(Boolean).join(" · ") || "No contact details"}</span>
                <span className="text-muted-foreground tabular-nums lg:text-right">{lagosDate(p.created_at)}</span>
              </Row>
            ))}
          </RowList>
          <Pager path="/admin/people" params={params} page={pg.page} size={pg.size} total={total ?? 0} noun="people" />
        </div>
      )}
    </>
  )
}

const COLS = "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,2fr)_8rem]"
