import type { Metadata } from "next"
import { AdminNav } from "@/components/admin/admin-nav"
import { AreaForm, CancellationRulesForm, HolidayList, PackageForm, ServiceForm, SettingForm } from "@/components/admin/settings-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { GROUP_TITLE, SETTING_DEFS, type CancellationRules, type Group } from "@/lib/admin/settings"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Settings | Loving Keepers admin" }

const SECTIONS = [
  ...(Object.keys(GROUP_TITLE) as Group[]).map((g) => ({ id: g, title: GROUP_TITLE[g] })),
  { id: "cancellation", title: "Cancellation rules" },
  { id: "holidays", title: "Public holidays" },
  { id: "services", title: "Services" },
  { id: "packages", title: "Packages" },
  { id: "areas", title: "Service areas" },
]

function Item({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-lg ring-1 ring-line">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-x-4 px-4 py-3 hover:bg-mist">
        <span className="font-bold">{title}</span>
        <span className="text-base text-muted-foreground">{sub}</span>
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  )
}

export default async function SettingsPage() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  if (access.session.profile.role !== "admin") {
    return (
      <>
        <AdminNav current="settings" />
        <h1 className="text-3xl">Settings</h1>
        <p className="mt-4">Only admins can change settings. Ask an admin if a price or rule needs to change.</p>
      </>
    )
  }

  const supabase = await createClient()
  const [{ data: settings }, { data: services }, { data: packages }, { data: areas }, { data: holidays }] = await Promise.all([
    supabase.from("settings").select("key, value, updated_at, profiles!settings_updated_by_fkey(full_name)"),
    supabase.from("services").select("*").order("sort_order"),
    supabase.from("packages").select("*").order("sort_order"),
    supabase.from("service_areas").select("*").order("city").order("name"),
    supabase
      .from("public_holidays")
      .select("id, day, name")
      .gte("day", new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10))
      .order("day"),
  ])
  const byKey = new Map((settings ?? []).map((s) => [s.key, s]))
  const changed = (key: string) => {
    const s = byKey.get(key)
    return s ? `Last changed ${lagosDateTime(s.updated_at)}${s.profiles?.full_name ? ` by ${s.profiles.full_name}` : ""}` : ""
  }
  const rules = (byKey.get("cancellation_rules")?.value ?? { family: [] }) as CancellationRules
  const mode = byKey.get("payment_mode")?.value

  return (
    <>
      <AdminNav current="settings" />
      <h1 className="text-3xl">Settings</h1>
      <p className="mt-2 max-w-prose">
        Prices, fees and rules used across the site. A change applies to new quotes and bookings only; bookings already made keep their
        price. Every change is checked by the database and kept in the audit log.
      </p>
      <nav aria-label="Settings sections" className="mt-6">
        <ul className="flex flex-wrap gap-x-4">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Payment mode">
          <p>
            {mode === "split_at_payment"
              ? "Split at payment: Paystack sends the caregiver's share to their subaccount when the family pays."
              : mode === "hold_and_release"
                ? "Paid from our balance: the family's payment comes to the Loving Keepers Paystack account, and each caregiver is sent their share by bank transfer once their payout is due."
                : String(mode ?? "Not set")}
          </p>
          <p className="mt-2 text-muted-foreground">
            This cannot be changed here. Changing it affects how every caregiver is paid.
          </p>
        </Panel>

        {(Object.keys(GROUP_TITLE) as Group[]).map((g) => (
          <section key={g} id={g} aria-labelledby={`${g}-h`} className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
            <h2 id={`${g}-h`} className="mb-4 text-xl">
              {GROUP_TITLE[g]}
            </h2>
            <div className="flex flex-col gap-3">
              {SETTING_DEFS.filter((d) => d.group === g && byKey.has(d.key)).map((d) => (
                <Item key={d.key} title={d.label} sub={changed(d.key)}>
                  <p className="mb-4 text-muted-foreground">{d.hint}</p>
                  <SettingForm settingKey={d.key} value={byKey.get(d.key)?.value} />
                </Item>
              ))}
            </div>
          </section>
        ))}

        <section id="cancellation" aria-labelledby="cancellation-h" className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
          <h2 id="cancellation-h" className="text-xl">
            Cancellation rules
          </h2>
          <p className="mt-1 mb-4 text-base text-muted-foreground">{changed("cancellation_rules")}</p>
          <CancellationRulesForm rules={rules.family ?? []} />
          {rules.caregiver && (
            <p className="mt-4 text-muted-foreground">
              When a caregiver cancels, the family gets {rules.caregiver.refund_bps / 100}% back and the caregiver gets{" "}
              {rules.caregiver.strikes} reliability {rules.caregiver.strikes === 1 ? "strike" : "strikes"}.
            </p>
          )}
        </section>

        <section id="holidays" aria-labelledby="holidays-h" className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
          <h2 id="holidays-h" className="text-xl">
            Public holidays
          </h2>
          <p className="mt-1 mb-4 max-w-prose text-muted-foreground">
            Care days on these dates cost the public holiday rate. Add Eid and Mawlid dates as soon as the Federal Government declares them,
            and any extra holiday it announces.
          </p>
          <HolidayList holidays={holidays ?? []} />
        </section>

        <section id="services" aria-labelledby="services-h" className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
          <h2 id="services-h" className="mb-4 text-xl">
            Services
          </h2>
          <p className="mb-4 text-muted-foreground">Prices are set per package below: care is booked by the day, week or month.</p>
          <div className="flex flex-col gap-3">
            {(services ?? []).map((s) => (
              <Item
                key={s.id}
                title={s.name}
                sub={s.active ? (s.needs_review ? "Offered, reviewed first" : "Offered") : "Not offered"}
              >
                <ServiceForm
                  s={{
                    id: s.id,
                    name: s.name,
                    description: s.description,
                    active: s.active,
                    needsReview: s.needs_review,
                    transportAtCost: s.transport_at_cost,
                    outOfScope: s.is_clinical,
                  }}
                />
              </Item>
            ))}
          </div>
        </section>

        <section id="packages" aria-labelledby="packages-h" className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
          <h2 id="packages-h" className="mb-4 text-xl">
            Packages
          </h2>
          <div className="flex flex-col gap-3">
            {(packages ?? []).map((p) => (
              <Item
                key={p.id}
                title={p.name}
                sub={p.active ? `${formatNaira(p.price_kobo)}, ${p.commission_bps / 100}% commission` : "Not offered"}
              >
                <PackageForm
                  pk={{
                    id: p.id,
                    name: p.name,
                    kind: p.kind,
                    priceKobo: p.price_kobo,
                    hours: p.hours,
                    days: p.days,
                    commissionBps: p.commission_bps,
                    specialNeedsUplift: p.special_needs_uplift,
                    needsReview: p.needs_review,
                    active: p.active,
                  }}
                />
              </Item>
            ))}
          </div>
        </section>

        <section id="areas" aria-labelledby="areas-h" className="scroll-mt-6 rounded-xl bg-card p-5 sm:p-6">
          <h2 id="areas-h" className="mb-4 text-xl">
            Service areas
          </h2>
          <p className="mb-4 text-muted-foreground">
            Caregivers are matched by distance from the centre of the family&apos;s area. Switching an area off stops new requests there;
            bookings already made go ahead.
          </p>
          <div className="flex flex-col gap-3">
            {(areas ?? []).map((a) => (
              <Item key={a.id} title={a.name} sub={`${a.city}${a.state && a.state !== a.city ? `, ${a.state}` : ""}, ${a.radius_km} km${a.active ? "" : a.recruiting ? ", recruiting caregivers" : ", not offered"}`}>
                <AreaForm
                  area={{
                    id: a.id,
                    name: a.name,
                    city: a.city,
                    lat: a.centre_lat,
                    lng: a.centre_lng,
                    radiusKm: a.radius_km,
                    state: a.state,
                    active: a.active,
                    recruiting: a.recruiting,
                  }}
                />
              </Item>
            ))}
            <Item title="Add an area" sub="">
              <AreaForm area={{ id: null, name: "", city: "", lat: null, lng: null, radiusKm: 5, state: null, active: false, recruiting: true }} />
            </Item>
          </div>
        </section>
      </div>
    </>
  )
}
