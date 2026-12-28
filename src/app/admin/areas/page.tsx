import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { FamilyNotifier, OpenAreaButton, type WaitingFamily } from "@/components/admin/area-controls"
import { areaReadiness, familyLikelyCovered, type AreaLite, type FamilyLite, type StateReadiness } from "@/lib/admin/areas"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Areas | Loving Keepers admin" }

const STATUS: Record<StateReadiness["status"], { label: string; className: string }> = {
  ready: { label: "Ready to open", className: "bg-primary text-primary-foreground" },
  recruiting: { label: "Recruiting caregivers", className: "bg-tint-sky" },
  interest: { label: "Interest only", className: "bg-mist" },
  open: { label: "Open", className: "bg-tint-lilac" },
}

export default async function AreasPage() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const isAdmin = access.session.profile.role === "admin"

  const supabase = await createClient()
  const [areas, caregivers, caregiverWaitlist, families, services, threshold] = await Promise.all([
    supabase.from("service_areas").select("id, name, city, state, active, recruiting, centre_lat, centre_lng, radius_km").order("name"),
    supabase.from("caregivers").select("status, home_area_id"),
    supabase.from("caregiver_waitlist").select("state, area, status"),
    supabase.from("care_waitlist").select("id, full_name, email, state, area, lat, lng, status, service_code, created_at").order("created_at"),
    supabase.from("services").select("code, name"),
    supabase.from("settings").select("value").eq("key", "area_ready_caregivers").maybeSingle(),
  ])
  const failed = areas.error ?? caregivers.error ?? caregiverWaitlist.error ?? families.error
  const need = Number(threshold.data?.value ?? 3) || 3

  const areaRows: AreaLite[] = (areas.data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    city: a.city,
    state: a.state,
    active: a.active,
    recruiting: a.recruiting,
    lat: a.centre_lat,
    lng: a.centre_lng,
    radiusKm: Number(a.radius_km),
  }))
  const familyRows = families.data ?? []
  const familyLite: FamilyLite[] = familyRows.map((f) => ({ id: f.id, state: f.state, area: f.area, lat: f.lat, lng: f.lng, status: f.status }))
  const states = areaReadiness({
    areas: areaRows,
    caregivers: (caregivers.data ?? []).map((c) => ({ status: c.status, homeAreaId: c.home_area_id })),
    caregiverWaitlist: caregiverWaitlist.data ?? [],
    families: familyLite,
    threshold: need,
  })
  const serviceName = new Map((services.data ?? []).map((s) => [s.code, s.name]))

  return (
    <>
      <AdminNav current="areas" />
      <h1 className="text-3xl">Areas</h1>
      <p className="mt-2 max-w-prose">
        Where caregivers and families are, state by state. An area opens in two steps: it recruits caregivers first, so people living
        there can apply and be checked, and it opens to families once {need} or more of them are approved.
      </p>
      <ol className="mt-4 flex max-w-prose list-decimal flex-col gap-1 pl-5 text-muted-foreground">
        <li>
          When a state has caregivers and families waiting, add a recruiting area for the town in{" "}
          <Link href="/admin/settings#areas" className="underline underline-offset-4">
            Settings
          </Link>
          . Keep it small enough for caregivers to travel across every day.
        </li>
        <li>Invite the caregivers on the waitlist in that state to apply for it.</li>
        <li>When the area shows &ldquo;Ready to open&rdquo;, open it, then email the families waiting there.</li>
      </ol>

      {failed ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The figures could not be loaded. Refresh the page.
        </p>
      ) : !states.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">No areas, caregivers or families waiting yet.</p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {states.map((s) => {
            const open = areaRows.filter((a) => a.active && (a.state ?? a.city) === s.state)
            const waiting: WaitingFamily[] = familyRows
              .filter((f) => f.status === "waiting" && f.state === s.state)
              .map((f) => ({
                id: f.id,
                name: f.full_name,
                email: f.email,
                area: f.area,
                service: f.service_code ? (serviceName.get(f.service_code) ?? null) : null,
                joined: lagosDateTime(f.created_at),
                likely: Object.fromEntries(open.map((a) => [a.id, familyLikelyCovered(familyLite.find((x) => x.id === f.id)!, a)])),
              }))
            return (
              <li key={s.state} className="rounded-xl bg-card p-5 ring-1 ring-border sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl">{s.state}</h2>
                  <span className={cn("rounded-full px-3 py-1 text-base font-bold", STATUS[s.status].className)}>{STATUS[s.status].label}</span>
                </div>
                <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1">
                  <div>
                    <dt className="inline text-muted-foreground">Caregivers on the waitlist: </dt>
                    <dd className="inline font-bold">{s.caregiversWaiting}</dd>
                  </div>
                  <div>
                    <dt className="inline text-muted-foreground">Families waiting: </dt>
                    <dd className="inline font-bold">{s.familiesWaiting}</dd>
                  </div>
                </dl>
                {s.towns.length > 0 && <p className="mt-1 text-base text-muted-foreground">Towns named: {s.towns.slice(0, 8).join(", ")}</p>}

                {s.areas.length > 0 && (
                  <ul className="mt-4 flex flex-col divide-y divide-line rounded-lg ring-1 ring-line">
                    {s.areas.map((a) => (
                      <li key={a.area.id} className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <span className="font-bold">
                            {a.area.name}
                            <span className="ml-2 font-normal text-muted-foreground">{a.stage === "open" ? "open to families" : "recruiting"}</span>
                          </span>
                          <span>
                            <strong>{a.approved}</strong> approved, {a.applying} applying
                          </span>
                        </div>
                        {a.ready && (
                          <p className="font-bold">
                            {a.approved} approved caregivers: ready to open.
                          </p>
                        )}
                        {a.stage === "recruiting" && !a.ready && (
                          <p className="text-muted-foreground">
                            {need - a.approved} more approved {need - a.approved === 1 ? "caregiver" : "caregivers"} needed before it opens.
                          </p>
                        )}
                        {a.thin && (
                          <p className="font-bold text-destructive">
                            Only {a.approved} approved {a.approved === 1 ? "caregiver" : "caregivers"}: families here may not get a match, or any cover
                            when a caregiver is away.
                          </p>
                        )}
                        {isAdmin && a.stage === "recruiting" && a.ready && <OpenAreaButton areaId={a.area.id} name={a.area.name} />}
                      </li>
                    ))}
                  </ul>
                )}

                {waiting.length > 0 && (
                  <details className="mt-4 group">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold underline underline-offset-4">
                      {waiting.length} waiting {waiting.length === 1 ? "family" : "families"}
                    </summary>
                    <div className="mt-2">
                      {isAdmin && open.length > 0 && (
                        <p className="mb-2 text-muted-foreground">
                          Families who look covered by the open area are ticked. Check before emailing: each family is emailed once.
                        </p>
                      )}
                      <FamilyNotifier areas={isAdmin ? open.map((a) => ({ id: a.id, name: a.name })) : []} families={waiting} />
                    </div>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
