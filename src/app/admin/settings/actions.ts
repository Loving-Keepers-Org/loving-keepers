"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { SETTING_DEFS, buildCancellationRules, buildSetting, fromDisplay, type RuleInput } from "@/lib/admin/settings"
import { requireArea } from "@/lib/auth/session"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"
import type { Json } from "@/lib/supabase/database.types"

// Admins only. Row level security allows writes to settings and the rate card for admins alone, the
// settings trigger checks every value again, and the audit trigger records each change with who made it.
async function admin() {
  const access = await requireArea("admin")
  if (!access.allowed || access.session.profile.role !== "admin") throw new Error("Admins only")
  return createClient()
}

const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

function afterSave() {
  revalidatePath("/admin/settings")
  revalidatePath("/admin/audit")
  // Public pages read prices and rules from these tables.
  revalidatePath("/", "layout")
}

async function writeSetting(key: string, value: unknown): Promise<ActionResult> {
  const supabase = await admin()
  const { data, error } = await supabase
    .from("settings")
    .update({ value: value as NonNullable<Json> })
    .eq("key", key)
    .select("key")
  if (error) return error.code === "P0001" ? { ok: false, message: error.message } : FAILED
  if (!data?.length) return { ok: false, message: "Only admins can change settings." }
  afterSave()
  return { ok: true }
}

export async function saveSetting(key: string, inputs: Record<string, string>): Promise<ActionResult> {
  const def = SETTING_DEFS.find((d) => d.key === key)
  if (!def) return FAILED
  const supabase = await admin()
  const { data: current } = await supabase.from("settings").select("value").eq("key", key).maybeSingle()
  const built = buildSetting(def, inputs, current?.value)
  if (!built.ok) return { ok: false, fieldErrors: built.errors }
  return writeSetting(key, built.value)
}

export async function saveCancellationRules(rows: RuleInput[]): Promise<ActionResult> {
  const parsed = z
    .array(z.object({ hours: z.string().max(10), share: z.string().max(10) }))
    .max(10)
    .safeParse(rows)
  if (!parsed.success) return FAILED
  const supabase = await admin()
  const { data: current } = await supabase.from("settings").select("value").eq("key", "cancellation_rules").maybeSingle()
  const built = buildCancellationRules(parsed.data, current?.value)
  if (!built.ok) return { ok: false, fieldErrors: built.errors, message: built.message }
  return writeSetting("cancellation_rules", built.value)
}

// ---------------------------------------------------------------------------
// Rate card and service areas
// ---------------------------------------------------------------------------
const money = (label: string) =>
  z.string().transform((s, ctx) => {
    const r = fromDisplay({ label, kind: "naira", min: 100, max: 100_000_000 }, s)
    if (!r.ok) ctx.addIssue({ code: "custom", message: r.message })
    return r.ok ? Number(r.value) : 0
  })
const percent = z.string().transform((s, ctx) => {
  const r = fromDisplay({ label: "Commission", kind: "percent", min: 0, max: 5000 }, s)
  if (!r.ok) ctx.addIssue({ code: "custom", message: r.message })
  return r.ok ? Number(r.value) : 0
})
const whole = (min: number, max: number, unit: string) =>
  z.string().transform((s, ctx) => {
    const r = fromDisplay({ label: unit, kind: "int", min, max, unit }, s)
    if (!r.ok) ctx.addIssue({ code: "custom", message: r.message })
    return r.ok ? Number(r.value) : 0
  })
const decimal = (min: number, max: number, message: string) =>
  z.string().transform((s, ctx) => {
    const n = Number(s.trim())
    if (s.trim() === "" || !Number.isFinite(n) || n < min || n > max) ctx.addIssue({ code: "custom", message })
    return n
  })

const serviceInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(3, "Enter a name").max(80),
  description: z.string().trim().max(500),
  active: z.boolean(),
  needsReview: z.boolean(),
  transportAtCost: z.boolean(),
})
export type ServiceInput = z.input<typeof serviceInput>

const packageInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(3, "Enter a name").max(80),
  price: money("Price"),
  hours: decimal(1, 24, "Between 1 and 24 hours a day"),
  days: whole(1, 7, "days"),
  commission: percent,
  specialNeedsUplift: z.boolean(),
  needsReview: z.boolean(),
  active: z.boolean(),
})
export type PackageInput = z.input<typeof packageInput>

const holidayInput = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose the date" }),
  name: z.string().trim().min(2, { error: "Enter the holiday's name" }).max(80),
})
export type HolidayInput = z.input<typeof holidayInput>

export async function addHoliday(input: HolidayInput): Promise<ActionResult> {
  const parsed = holidayInput.safeParse(input)
  if (!parsed.success) return fieldErrors(parsed.error)
  const supabase = await admin()
  const { data, error } = await supabase.from("public_holidays").insert(parsed.data).select("id")
  if (error?.code === "23505") return { ok: false, fieldErrors: { day: "That date is already a holiday" } }
  return result(error, data)
}

export async function removeHoliday(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return FAILED
  const supabase = await admin()
  const { data, error } = await supabase.from("public_holidays").delete().eq("id", id).select("id")
  return result(error, data)
}

const areaInput = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(3, "Enter a name").max(80),
  city: z.string().trim().min(2, "Enter the city").max(60),
  lat: decimal(4, 14, "A latitude inside Nigeria, between 4 and 14"),
  lng: decimal(2.5, 15, "A longitude inside Nigeria, between 2.5 and 15"),
  radius: decimal(0.5, 100, "Between 0.5 and 100 km"),
  state: z.enum(NIGERIAN_STATES, { error: "Choose the state" }),
  active: z.boolean(),
  /** Caregivers can apply for this area before families can book in it. */
  recruiting: z.boolean(),
})
export type AreaInput = z.input<typeof areaInput>

function fieldErrors(error: z.ZodError): ActionResult {
  return { ok: false, fieldErrors: Object.fromEntries(error.issues.map((i) => [String(i.path[0]), i.message])) }
}

function result(error: { code?: string; message: string } | null, rows: unknown[] | null): ActionResult {
  if (error)
    return error.code === "23505"
      ? { ok: false, fieldErrors: { name: "That name is already used" } }
      : error.code === "23514"
        ? { ok: false, message: "That breaks a rule on this table: check the values." }
        : FAILED
  if (!rows?.length) return { ok: false, message: "Only admins can change the rate card." }
  afterSave()
  return { ok: true }
}

export async function saveService(input: ServiceInput): Promise<ActionResult> {
  const parsed = serviceInput.safeParse(input)
  if (!parsed.success) return fieldErrors(parsed.error)
  const v = parsed.data
  const supabase = await admin()
  const { data: svc } = await supabase.from("services").select("is_clinical").eq("id", v.id).maybeSingle()
  if (svc?.is_clinical && v.active)
    return { ok: false, fieldErrors: { active: "This service is outside what Loving Keepers offers and cannot be switched on." } }
  const { data, error } = await supabase
    .from("services")
    .update({
      name: v.name,
      description: v.description,
      active: v.active,
      needs_review: v.needsReview,
      transport_at_cost: v.transportAtCost,
    })
    .eq("id", v.id)
    .select("id")
  return result(error, data)
}

export async function savePackage(input: PackageInput): Promise<ActionResult> {
  const parsed = packageInput.safeParse(input)
  if (!parsed.success) return fieldErrors(parsed.error)
  const v = parsed.data
  const supabase = await admin()
  const { data, error } = await supabase
    .from("packages")
    .update({
      name: v.name,
      price_kobo: v.price,
      hours: v.hours,
      days: v.days,
      commission_bps: v.commission,
      special_needs_uplift: v.specialNeedsUplift,
      needs_review: v.needsReview,
      active: v.active,
    })
    .eq("id", v.id)
    .select("id")
  return result(error, data)
}

export async function saveArea(input: AreaInput): Promise<ActionResult> {
  const parsed = areaInput.safeParse(input)
  if (!parsed.success) return fieldErrors(parsed.error)
  const v = parsed.data
  const supabase = await admin()
  const row = { name: v.name, city: v.city, state: v.state, centre_lat: v.lat, centre_lng: v.lng, radius_km: v.radius, active: v.active, recruiting: v.recruiting }
  const { data, error } = v.id
    ? await supabase.from("service_areas").update(row).eq("id", v.id).select("id")
    : await supabase.from("service_areas").insert(row).select("id")
  return result(error, data)
}
