"use client"

import { useState, useTransition } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CheckboxRow } from "@/components/ui/checkbox-row"
import { Field, FormMessage } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { DatePicker, Dropdown } from "@/components/ui/pickers"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import {
  addHoliday,
  removeHoliday,
  saveArea,
  saveCancellationRules,
  savePackage,
  saveService,
  saveSetting,
  type AreaInput,
  type PackageInput,
  type ServiceInput,
} from "@/app/admin/settings/actions"
import { SETTING_DEFS, partId, rangeMessage, toDisplay, type RuleInput, type SettingDef } from "@/lib/admin/settings"
import type { ActionResult } from "@/lib/validation/auth"

type Msg = { tone: "error" | "info"; text: string } | null

/** Shared save handling: field errors next to fields, anything else above the button. */
function useSave() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<Msg>(null)
  const [pending, start] = useTransition()
  function save(run: () => Promise<ActionResult>, done = "Saved. The change is in the audit log.") {
    start(async () => {
      setMessage(null)
      setErrors({})
      const res = await run()
      if (res.ok) setMessage({ tone: "info", text: done })
      else {
        setErrors(res.fieldErrors ?? {})
        setMessage({ tone: "error", text: res.message ?? "Check the values marked below." })
      }
    })
  }
  return { errors, message, pending, save }
}

function unitLabel(kind: string, unit?: string) {
  if (kind === "percent") return "%"
  if (kind === "naira") return "₦"
  return unit ?? ""
}

/** Takes the setting's key, not its definition: a definition can hold a RegExp, which cannot be passed from a server page. */
export function SettingForm({ settingKey, value }: { settingKey: string; value: unknown }) {
  const def = SETTING_DEFS.find((d) => d.key === settingKey)
  if (!def) return null
  return <SettingFormFor def={def} value={value} />
}

function SettingFormFor({ def, value }: { def: SettingDef; value: unknown }) {
  const initial = Object.fromEntries(
    def.parts.map((p) => [partId(def.key, p), toDisplay(p.kind, p.sub ? (value as Record<string, unknown> | null)?.[p.sub] : value)]),
  )
  const [inputs, setInputs] = useState<Record<string, string>>(initial)
  const { errors, message, pending, save } = useSave()
  const changed = Object.keys(inputs).some((k) => inputs[k] !== initial[k])

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save(() => saveSetting(def.key, inputs))
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {def.parts.map((p) => {
          const id = partId(def.key, p)
          const unit = unitLabel(p.kind, p.unit)
          return (
            <Field
              key={id}
              id={id}
              label={def.parts.length > 1 ? `${p.label}${unit ? ` (${unit})` : ""}` : `${def.label}${unit ? ` (${unit})` : ""}`}
              hint={p.kind === "text" ? undefined : rangeMessage(p)}
              error={errors[id]}
            >
              {(a) => (
                <Input
                  {...a}
                  inputMode={p.kind === "text" ? undefined : p.kind === "int" ? "numeric" : "decimal"}
                  value={inputs[id] ?? ""}
                  onChange={(e) => setInputs((s) => ({ ...s, [id]: e.target.value }))}
                />
              )}
            </Field>
          )
        })}
      </div>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending} disabled={!changed}>
        Save {def.label.toLowerCase()}
      </Button>
    </form>
  )
}

export function CancellationRulesForm({ rules }: { rules: { min_hours_before: number; caregiver_share_bps: number }[] }) {
  const [rows, setRows] = useState<RuleInput[]>(
    rules.map((r) => ({ hours: String(r.min_hours_before), share: toDisplay("percent", r.caregiver_share_bps) })),
  )
  const { errors, message, pending, save } = useSave()
  const set = (i: number, patch: Partial<RuleInput>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save(() => saveCancellationRules(rows))
      }}
    >
      <p>
        The first rule whose notice is met applies. The caregiver keeps their share of the care price; the family gets the rest back. A
        no-show uses the 0-hour rule.
      </p>
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 rounded-lg bg-mist p-3">
            <Field id={`rule.${i}.hours`} label="Hours of notice, at least" error={errors[`rule.${i}.hours`]}>
              {(a) => <Input {...a} inputMode="numeric" value={r.hours} onChange={(e) => set(i, { hours: e.target.value })} />}
            </Field>
            <Field id={`rule.${i}.share`} label="Caregiver keeps (%)" error={errors[`rule.${i}.share`]}>
              {(a) => <Input {...a} inputMode="decimal" value={r.share} onChange={(e) => set(i, { share: e.target.value })} />}
            </Field>
            <Button
              type="button"
              variant="outline"
              aria-label={`Remove the rule for ${r.hours || "these"} hours`}
              disabled={rows.length <= 1}
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 10}
          onClick={() => setRows((rs) => [...rs, { hours: "", share: "" }])}
        >
          <Plus aria-hidden /> Add a rule
        </Button>
        <Button type="submit" variant="outline" loading={pending}>
          Save cancellation rules
        </Button>
      </div>
    </form>
  )
}

export type ServiceRow = {
  id: string
  name: string
  description: string
  active: boolean
  needsReview: boolean
  transportAtCost: boolean
  outOfScope: boolean
}

export function ServiceForm({ s }: { s: ServiceRow }) {
  const [v, setV] = useState<ServiceInput>({
    id: s.id,
    name: s.name,
    description: s.description,
    active: s.active,
    needsReview: s.needsReview,
    transportAtCost: s.transportAtCost,
  })
  const { errors, message, pending, save } = useSave()
  const p = `svc-${s.id}`
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save(() => saveService(v))
      }}
    >
      <Field id={`${p}-name`} label="Name" error={errors.name}>
        {(a) => <Input {...a} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}
      </Field>
      <Field id={`${p}-desc`} label="Description" hint="Shown to families." error={errors.description}>
        {(a) => <Textarea {...a} rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}
      </Field>
      <div className="flex flex-col">
        <CheckboxRow
          label="Offered"
          description={s.outOfScope ? "Outside what Loving Keepers offers. It stays off." : undefined}
          disabled={s.outOfScope}
          checked={v.active}
          onChange={(e) => setV({ ...v, active: e.target.checked })}
        />
        {errors.active && <p className="text-base font-bold text-destructive">{errors.active}</p>}
        <CheckboxRow
          label="A coordinator reviews each request first"
          checked={v.needsReview}
          onChange={(e) => setV({ ...v, needsReview: e.target.checked })}
        />
        <CheckboxRow
          label="Transport charged at cost"
          checked={v.transportAtCost}
          onChange={(e) => setV({ ...v, transportAtCost: e.target.checked })}
        />
      </div>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Save {s.name}
      </Button>
    </form>
  )
}

export type PackageRow = {
  id: string
  name: string
  kind: string
  priceKobo: number
  hours: number
  days: number
  commissionBps: number
  specialNeedsUplift: boolean
  needsReview: boolean
  active: boolean
}

export function PackageForm({ pk }: { pk: PackageRow }) {
  const [v, setV] = useState<PackageInput>({
    id: pk.id,
    name: pk.name,
    price: toDisplay("naira", pk.priceKobo),
    hours: String(pk.hours),
    days: String(pk.days),
    commission: toDisplay("percent", pk.commissionBps),
    specialNeedsUplift: pk.specialNeedsUplift,
    needsReview: pk.needsReview,
    active: pk.active,
  })
  const { errors, message, pending, save } = useSave()
  const p = `pkg-${pk.id}`
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save(() => savePackage(v))
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${p}-name`} label="Name" error={errors.name}>
          {(a) => <Input {...a} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}
        </Field>
        <Field
          id={`${p}-price`}
          label={pk.kind === "shift" ? "Price per shift (₦)" : pk.kind === "weekly" ? "Price per week (₦)" : "Price per month (₦)"}
          error={errors.price}
        >
          {(a) => <Input {...a} inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />}
        </Field>
        <Field id={`${p}-hours`} label="Hours a day" error={errors.hours}>
          {(a) => <Input {...a} inputMode="decimal" value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.value })} />}
        </Field>
        <Field id={`${p}-days`} label={pk.kind === "shift" ? "Days" : "Working days a week"} error={errors.days}>
          {(a) => <Input {...a} inputMode="numeric" value={v.days} onChange={(e) => setV({ ...v, days: e.target.value })} />}
        </Field>
        <Field id={`${p}-comm`} label="Commission (%)" hint="Between 0% and 50%" error={errors.commission}>
          {(a) => <Input {...a} inputMode="decimal" value={v.commission} onChange={(e) => setV({ ...v, commission: e.target.value })} />}
        </Field>
      </div>
      <div className="flex flex-col">
        <CheckboxRow label="Offered" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
        <CheckboxRow
          label="Special needs uplift applies"
          checked={v.specialNeedsUplift}
          onChange={(e) => setV({ ...v, specialNeedsUplift: e.target.checked })}
        />
        <CheckboxRow
          label="A coordinator reviews each request first"
          checked={v.needsReview}
          onChange={(e) => setV({ ...v, needsReview: e.target.checked })}
        />
      </div>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        Save {pk.name}
      </Button>
    </form>
  )
}

export type AreaRow = {
  id: string | null
  name: string
  city: string
  lat: number | null
  lng: number | null
  radiusKm: number | null
  state: string | null
  active: boolean
  recruiting: boolean
}

export function AreaForm({ area }: { area: AreaRow }) {
  const blank = area.id === null
  const start = (): AreaInput => ({
    id: area.id,
    name: area.name,
    city: area.city,
    lat: area.lat === null ? "" : String(area.lat),
    lng: area.lng === null ? "" : String(area.lng),
    radius: area.radiusKm === null ? "" : String(area.radiusKm),
    state: (area.state ?? "") as AreaInput["state"],
    active: area.active,
    recruiting: area.recruiting,
  })
  const [v, setV] = useState<AreaInput>(start)
  const { errors, message, pending, save } = useSave()
  const p = `area-${area.id ?? "new"}`
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save(
          async () => {
            const res = await saveArea(v)
            if (res.ok && blank) setV(start())
            return res
          },
          blank ? "Area added. The change is in the audit log." : undefined,
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${p}-name`} label="Name" error={errors.name}>
          {(a) => <Input {...a} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}
        </Field>
        <Field id={`${p}-city`} label="City" error={errors.city}>
          {(a) => <Input {...a} value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} />}
        </Field>
        <Field id={`${p}-state`} label="State" error={errors.state}>
          {(a) => (
            <Dropdown
              {...a}
              value={v.state}
              onChange={(s) => setV({ ...v, state: s as AreaInput["state"] })}
              placeholder="Choose"
              options={NIGERIAN_STATES.map((s) => ({ value: s, label: s }))}
            />
          )}
        </Field>
        <Field id={`${p}-lat`} label="Centre latitude" hint="From a map, for example 6.4474" error={errors.lat}>
          {(a) => <Input {...a} inputMode="decimal" value={v.lat} onChange={(e) => setV({ ...v, lat: e.target.value })} />}
        </Field>
        <Field id={`${p}-lng`} label="Centre longitude" hint="For example 3.4723" error={errors.lng}>
          {(a) => <Input {...a} inputMode="decimal" value={v.lng} onChange={(e) => setV({ ...v, lng: e.target.value })} />}
        </Field>
        <Field id={`${p}-radius`} label="Radius (km)" error={errors.radius}>
          {(a) => <Input {...a} inputMode="decimal" value={v.radius} onChange={(e) => setV({ ...v, radius: e.target.value })} />}
        </Field>
      </div>
      <div className="flex flex-col">
        <CheckboxRow
          label="Recruiting: caregivers can apply for this area"
          description="Use this before the area opens, so caregivers living there can be checked and approved first."
          checked={v.recruiting}
          onChange={(e) => setV({ ...v, recruiting: e.target.checked })}
        />
        <CheckboxRow label="Families can book in this area" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
      </div>
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <Button type="submit" variant="outline" className="self-start" loading={pending}>
        {blank ? "Add the area" : `Save ${area.name}`}
      </Button>
    </form>
  )
}

export function HolidayList({ holidays }: { holidays: { id: string; day: string; name: string }[] }) {
  const [v, setV] = useState({ day: "", name: "" })
  const { errors, message, pending, save } = useSave()
  const [removing, startRemove] = useTransition()
  const [removeError, setRemoveError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-6">
      {holidays.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-lg ring-1 ring-line">
          {holidays.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
              <span>
                <span className="font-bold">{h.name}</span>{" "}
                <span className="text-muted-foreground">
                  {new Date(`${h.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={removing}
                onClick={() =>
                  startRemove(async () => {
                    setRemoveError(null)
                    const res = await removeHoliday(h.id)
                    if (!res.ok) setRemoveError(res.message ?? "That did not save. Try again.")
                  })
                }
              >
                <Trash2 aria-hidden className="size-4" />
                Remove <span className="sr-only">{h.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No upcoming public holidays. Add them below.</p>
      )}
      {removeError && <FormMessage tone="error">{removeError}</FormMessage>}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save(async () => {
            const res = await addHoliday(v)
            if (res.ok) setV({ day: "", name: "" })
            return res
          }, "Added. Quotes for that day now include the holiday rate.")
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="holiday-day" label="Date" error={errors.day}>
            {(a) => <DatePicker {...a} value={v.day} onChange={(day) => setV({ ...v, day })} min={new Date().toISOString().slice(0, 10)} max={`${new Date().getUTCFullYear() + 2}-12-31`} />}
          </Field>
          <Field id="holiday-name" label="Name" hint="For example, Eid al-Fitr" error={errors.name}>
            {(a) => <Input {...a} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}
          </Field>
        </div>
        {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
        <Button type="submit" variant="outline" className="self-start" loading={pending}>
          <Plus aria-hidden className="size-4" />
          Add holiday
        </Button>
      </form>
    </div>
  )
}
