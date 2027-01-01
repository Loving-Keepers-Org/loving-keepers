import type { Metadata } from "next"
import { cn } from "cn"
import { AreaActions } from "@/components/admin/area-controls"
import { lgaActivity, type LgaActivity } from "@/lib/admin/areas"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Areas | Loving Keepers admin" }

const STAGE: Record<LgaActivity["stage"], { label: string; className: string }> = {
  open: { label: "Open", className: "bg-primary text-primary-foreground" },
  closed: { label: "Not open yet", className: "bg-tint-sky" },
  paused: { label: "Paused", className: "bg-mist" },
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

export default async function AreasPage() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const isAdmin = access.session.profile.role === "admin"

  const supabase = await createClient()
  const [areas, caregivers, caregiverWaitlist, families, threshold] = await Promise.all([
    supabase.from("service_areas").select("id, name, state, active, auto_open, opened_at").order("state").order("name").limit(1000),
    supabase.from("caregivers").select("status, home_area_id"),
    supabase.from("caregiver_waitlist").select("state, area, status").limit(10000),
    supabase.from("care_waitlist").select("area_id, state, area, status").limit(10000),
    supabase.from("settings").select("value").eq("key", "area_ready_caregivers").maybeSingle(),
  ])
  const failed = areas.error ?? caregivers.error ?? caregiverWaitlist.error ?? families.error
  const need = Number(threshold.data?.value ?? 2) || 2

  const groups = lgaActivity({
    areas: (areas.data ?? []).map((a) => ({ id: a.id, name: a.name, state: a.state ?? "", active: a.active, autoOpen: a.auto_open, openedAt: a.opened_at })),
    caregivers: (caregivers.data ?? []).map((c) => ({ status: c.status, homeAreaId: c.home_area_id })),
    caregiverWaitlist: caregiverWaitlist.data ?? [],
    families: (families.data ?? []).map((f) => ({ areaId: f.area_id, state: f.state, area: f.area, status: f.status })),
    threshold: need,
  })
  const openCount = groups.reduce((n, g) => n + g.open, 0)

  return (
    <>
      <h1 className="text-3xl">Areas</h1>
      <p className="mt-2 max-w-prose">
        Areas are Nigeria&apos;s 774 local government areas. Families and caregivers choose theirs from a list. An LGA opens to families
        by itself once <strong>{plural(need, "approved caregiver lives", "approved caregivers live")}</strong> there, and the families
        waiting in it are emailed straight away. You get an email when one opens, and when an open LGA drops below {need}.
      </p>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Pause an LGA to stop new requests there; it stays closed until you open it or let it open by itself. Change the number of
        caregivers in Settings (area_ready_caregivers).
      </p>

      {failed ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The figures could not be loaded. Refresh the page.
        </p>
      ) : (
        <>
          <p className="mt-6 font-bold">
            {plural(openCount, "LGA open", "LGAs open")} to families. Below: every LGA that is open or paused, or has caregivers or people
            waiting.
          </p>
          {!groups.length ? (
            <p className="mt-4 rounded-xl bg-card p-6 text-muted-foreground">No LGA is open, and nobody is waiting anywhere yet.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-4">
              {groups.map((g) => (
                <li key={g.state} className="rounded-xl bg-card p-5 ring-1 ring-border sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 className="text-xl">{g.state}</h2>
                    <p className="text-muted-foreground">
                      {plural(g.open, "open", "open")} · {plural(g.familiesWaiting, "family", "families")} waiting ·{" "}
                      {plural(g.caregiversWaiting, "caregiver", "caregivers")} on the waitlist
                    </p>
                  </div>
                  <ul className="mt-4 flex flex-col divide-y divide-line rounded-lg ring-1 ring-line">
                    {g.lgas.map((l) => (
                      <li key={l.area.id} className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                          <span className="flex flex-wrap items-center gap-2 font-bold">
                            {l.area.name}
                            <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-bold", STAGE[l.stage].className)}>{STAGE[l.stage].label}</span>
                          </span>
                          <span>
                            <strong>{l.approved}</strong> approved, {l.applying} applying · {plural(l.familiesWaiting, "family", "families")} waiting
                            {l.caregiversWaiting > 0 && <> · {plural(l.caregiversWaiting, "caregiver", "caregivers")} on the waitlist</>}
                          </span>
                        </div>
                        {l.stage === "open" && l.area.openedAt && <p className="text-muted-foreground">Open since {lagosDateTime(l.area.openedAt)}.</p>}
                        {l.stage === "closed" && (
                          <p className="text-muted-foreground">
                            Opens by itself after {plural(l.toOpen, "more approved caregiver", "more approved caregivers")}.
                          </p>
                        )}
                        {l.short && (
                          <p className="font-bold text-destructive">
                            Only {plural(l.approved, "approved caregiver", "approved caregivers")}: families here may not get a match, or cover when a
                            caregiver is away.
                          </p>
                        )}
                        {isAdmin && <AreaActions areaId={l.area.id} name={l.area.name} stage={l.stage} />}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}
