"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { kickOutbox } from "@/lib/notify/outbox"
import { redirect } from "next/navigation"
import { getMyCaregiver, getSetting, SIGNED_URL_SECONDS } from "@/lib/caregiver/data"
import { CHECKS_WORDING_VERSION } from "@/content/check-consent"
import { createAdminClient } from "@/lib/supabase/admin"
import { normalisePhone } from "@/lib/phone"
import { createSubaccount, createTransferRecipient, listBanks, paystackConfigured, resolveAccount } from "@/lib/paystack/client"
import { fieldErrorsFrom, type ActionResult } from "@/lib/validation/auth"
import {
  aboutSchema,
  availabilitySchema,
  bankDetailsSchema,
  blockSchema,
  PHOTO_MIME,
  referenceSchema,
  servicesSchema,
  uploadRequestSchema,
  type AboutInput,
  type AvailabilityInput,
  type BankDetailsInput,
  type BlockInput,
  type ReferenceInput,
  type ServicesInput,
} from "@/lib/validation/caregiver"

const SAVE_FAILED: ActionResult = {
  ok: false,
  message: "We could not save that. Check your connection and try again.",
}

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

async function markStepReached(step: number) {
  const { caregiver, supabase } = await getMyCaregiver()
  if (caregiver.application_step < step) {
    await supabase.from("caregivers").update({ application_step: step }).eq("id", caregiver.id)
  }
}

function refresh() {
  kickOutbox() // send what this change queued
  revalidatePath("/caregiver", "layout")
}

// ---------------------------------------------------------------------------
// Step 1: about you
// ---------------------------------------------------------------------------
export async function saveAbout(input: AboutInput): Promise<ActionResult> {
  const parsed = aboutSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { session, caregiver, supabase } = await getMyCaregiver()
  const v = parsed.data

  const { data: area } = await supabase
    .from("service_areas")
    .select("id, centre_lat, centre_lng")
    .eq("id", v.homeAreaId)
    .or("active.eq.true,recruiting.eq.true")
    .maybeSingle()
  if (!area) return { ok: false, fieldErrors: { homeAreaId: "Choose your local government area from the list" } }

  const { error: nameError } = await supabase
    .from("profiles")
    .update({ full_name: v.fullName })
    .eq("id", session.profile.id)
  const { error } = await supabase
    .from("caregivers")
    .update({
      date_of_birth: v.dateOfBirth,
      home_area_id: area.id,
      // Distance is measured from the centre of the home area; exact addresses are not collected.
      home_lat: area.centre_lat,
      home_lng: area.centre_lng,
      languages: [...new Set(v.languages)],
      years_experience: v.yearsExperience,
      age_groups: v.ageGroups,
      bio: v.bio,
    })
    .eq("id", caregiver.id)
  if (error || nameError) return SAVE_FAILED
  await markStepReached(2)
  refresh()
  return { ok: true }
}

/** Returns a one-time link the browser uploads the photo to, straight into private storage. */
export async function createPhotoUpload(input: { contentType: string; size: number }) {
  const { caregiver, supabase } = await getMyCaregiver()
  if (!(PHOTO_MIME as readonly string[]).includes(input.contentType)) {
    return { ok: false as const, message: "Use a JPG, PNG or WebP photo" }
  }
  if (input.size > 5 * 1024 * 1024) return { ok: false as const, message: "The photo must be under 5 MB" }
  const path = `${caregiver.id}/photo-${randomUUID()}.${EXT[input.contentType]}`
  const { data, error } = await supabase.storage.from("caregiver-photos").createSignedUploadUrl(path)
  if (error || !data) return { ok: false as const, message: "We could not start the upload. Try again." }
  return { ok: true as const, path: data.path, token: data.token }
}

export async function setPhoto(path: string): Promise<ActionResult> {
  const { caregiver, supabase } = await getMyCaregiver()
  const folder = `${caregiver.id}/`
  if (!path.startsWith(folder) || path.includes("..")) return { ok: false, message: "That photo is not yours" }
  const { data: found } = await supabase.storage
    .from("caregiver-photos")
    .list(caregiver.id, { search: path.slice(folder.length) })
  if (!found?.length) return { ok: false, message: "The photo did not finish uploading. Try again." }

  const { error } = await supabase.from("caregivers").update({ photo_path: path }).eq("id", caregiver.id)
  if (error) return SAVE_FAILED
  if (caregiver.photo_path && caregiver.photo_path !== path) {
    await supabase.storage.from("caregiver-photos").remove([caregiver.photo_path])
  }
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Step 2: services and travel
// ---------------------------------------------------------------------------
export async function saveServices(input: ServicesInput): Promise<ActionResult> {
  const parsed = servicesSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { caregiver, supabase } = await getMyCaregiver()

  const [{ data: offered }, { data: existing }] = await Promise.all([
    supabase.from("services").select("code").eq("active", true).eq("is_clinical", false).is("components", null),
    supabase.from("caregiver_services").select("id, service_code, status").eq("caregiver_id", caregiver.id),
  ])
  const offeredCodes = new Set((offered ?? []).map((s) => s.code))
  const chosen = new Set(parsed.data.serviceCodes.filter((c) => offeredCodes.has(c)))
  if (!chosen.size) return { ok: false, fieldErrors: { serviceCodes: "Choose at least one service" } }

  const have = new Map((existing ?? []).map((s) => [s.service_code, s]))
  const toAdd = [...chosen].filter((c) => !have.has(c))
  // Only services still waiting for review can be withdrawn; approved ones stay.
  const toRemove = (existing ?? []).filter((s) => s.status === "pending" && !chosen.has(s.service_code)).map((s) => s.id)

  if (toAdd.length) {
    const { error } = await supabase
      .from("caregiver_services")
      .insert(toAdd.map((service_code) => ({ caregiver_id: caregiver.id, service_code })))
    if (error) return SAVE_FAILED
  }
  if (toRemove.length) {
    const { error } = await supabase.from("caregiver_services").delete().in("id", toRemove)
    if (error) return SAVE_FAILED
  }
  const { error } = await supabase
    .from("caregivers")
    .update({ travel_radius_km: parsed.data.travelRadiusKm })
    .eq("id", caregiver.id)
  if (error) return SAVE_FAILED
  await markStepReached(3)
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Step 3: weekly availability and blocked dates
// ---------------------------------------------------------------------------
export async function saveAvailability(input: AvailabilityInput): Promise<ActionResult> {
  const parsed = availabilitySchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check your times" }
  if (!parsed.data.slots.length) return { ok: false, message: "Add at least one time you can work" }
  const { caregiver, supabase } = await getMyCaregiver()

  // Insert the new times before removing the old ones, so a failure never leaves the week empty.
  const { data: old } = await supabase.from("availability").select("id").eq("caregiver_id", caregiver.id)
  const { error } = await supabase.from("availability").insert(
    parsed.data.slots.map((s) => ({
      caregiver_id: caregiver.id,
      weekday: s.weekday,
      start_time: s.start,
      end_time: s.end,
    })),
  )
  if (error) return SAVE_FAILED
  if (old?.length) {
    await supabase
      .from("availability")
      .delete()
      .in(
        "id",
        old.map((r) => r.id),
      )
  }
  await markStepReached(4)
  refresh()
  return { ok: true }
}

export async function addBlockedDates(input: BlockInput): Promise<ActionResult> {
  const parsed = blockSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { caregiver, supabase } = await getMyCaregiver()
  const { error } = await supabase.from("availability_blocks").insert({
    caregiver_id: caregiver.id,
    starts_on: parsed.data.startsOn,
    ends_on: parsed.data.endsOn,
    reason: parsed.data.reason,
  })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function removeBlockedDates(id: string): Promise<ActionResult> {
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.from("availability_blocks").delete().eq("id", id)
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Step 4: documents, references, consent to checks
// ---------------------------------------------------------------------------
export async function createDocumentUpload(input: { type: string; contentType: string; size: number }) {
  const parsed = uploadRequestSchema.safeParse(input)
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Check the file" }
  const maxBytes = (await getSetting<number>("document_max_bytes")) ?? 10 * 1024 * 1024
  if (parsed.data.size > maxBytes) {
    return { ok: false as const, message: `The file must be under ${Math.round(maxBytes / 1024 / 1024)} MB` }
  }
  const { caregiver, supabase } = await getMyCaregiver()
  const path = `${caregiver.id}/${parsed.data.type}/${randomUUID()}.${EXT[parsed.data.contentType]}`
  const { data, error } = await supabase.storage.from("caregiver-documents").createSignedUploadUrl(path)
  if (error || !data) return { ok: false as const, message: "We could not start the upload. Try again." }
  return { ok: true as const, path: data.path, token: data.token }
}

export async function recordDocument(input: { type: string; path: string }): Promise<ActionResult> {
  const parsed = uploadRequestSchema.shape.type.safeParse(input.type)
  if (!parsed.success) return { ok: false, message: "Unknown document type" }
  const { caregiver, supabase } = await getMyCaregiver()
  const folder = `${caregiver.id}/${parsed.data}`
  if (!input.path.startsWith(`${folder}/`) || input.path.includes("..")) {
    return { ok: false, message: "That file is not yours" }
  }
  const { data: found } = await supabase.storage
    .from("caregiver-documents")
    .list(folder, { search: input.path.slice(folder.length + 1) })
  if (!found?.length) return { ok: false, message: "The file did not finish uploading. Try again." }

  const { error } = await supabase
    .from("caregiver_documents")
    .insert({ caregiver_id: caregiver.id, type: parsed.data, storage_path: input.path })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function removeDocument(id: string): Promise<ActionResult> {
  const { caregiver, supabase } = await getMyCaregiver()
  const { data: doc } = await supabase
    .from("caregiver_documents")
    .select("id, storage_path, status")
    .eq("id", id)
    .eq("caregiver_id", caregiver.id)
    .maybeSingle()
  if (!doc) return { ok: false, message: "That document was not found" }
  if (doc.status !== "uploaded") return { ok: false, message: "Our team has already checked this document" }
  const { error } = await supabase.from("caregiver_documents").delete().eq("id", doc.id)
  if (error) return SAVE_FAILED
  await supabase.storage.from("caregiver-documents").remove([doc.storage_path])
  refresh()
  return { ok: true }
}

/** A link to view one of your own documents, valid for 10 minutes. */
export async function documentLink(id: string): Promise<{ url: string | null }> {
  const { caregiver, supabase } = await getMyCaregiver()
  const { data: doc } = await supabase
    .from("caregiver_documents")
    .select("storage_path")
    .eq("id", id)
    .eq("caregiver_id", caregiver.id)
    .maybeSingle()
  if (!doc) return { url: null }
  const { data } = await supabase.storage
    .from("caregiver-documents")
    .createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS)
  return { url: data?.signedUrl ?? null }
}

export async function addReference(input: ReferenceInput): Promise<ActionResult> {
  const parsed = referenceSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { caregiver, supabase } = await getMyCaregiver()
  const { count } = await supabase
    .from("caregiver_references")
    .select("id", { count: "exact", head: true })
    .eq("caregiver_id", caregiver.id)
  if ((count ?? 0) >= 3) return { ok: false, message: "You can add up to 3 references" }
  const { error } = await supabase.from("caregiver_references").insert({
    caregiver_id: caregiver.id,
    name: parsed.data.name,
    phone: normalisePhone(parsed.data.phone)!,
    relationship: parsed.data.relationship,
  })
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function removeReference(id: string): Promise<ActionResult> {
  const { caregiver, supabase } = await getMyCaregiver()
  const { error } = await supabase.from("caregiver_references").delete().eq("id", id).eq("caregiver_id", caregiver.id)
  if (error) return SAVE_FAILED
  refresh()
  return { ok: true }
}

export async function giveCheckConsent(): Promise<ActionResult> {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const { data: existing } = await supabase
    .from("consents")
    .select("id")
    .eq("profile_id", session.profile.id)
    .eq("subject", "background_checks")
    .is("withdrawn_at", null)
    .maybeSingle()
  if (!existing) {
    const { error } = await supabase.from("consents").insert({
      profile_id: session.profile.id,
      subject: "background_checks",
      subject_id: caregiver.id,
      wording_version: CHECKS_WORDING_VERSION,
    })
    if (error) return SAVE_FAILED
  }
  await markStepReached(5)
  refresh()
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Step 5: send the application
// ---------------------------------------------------------------------------
export async function submitApplication(): Promise<ActionResult> {
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("submit_caregiver_application")
  if (error) {
    return error.hint === "missing"
      ? { ok: false, message: "Some parts are still missing. Finish the steps marked below, then send it again." }
      : SAVE_FAILED
  }
  refresh()
  redirect("/caregiver?sent=1")
}

// ---------------------------------------------------------------------------
// After approval: agreement and payout account
// ---------------------------------------------------------------------------
export async function acceptAgreement(version: string): Promise<ActionResult> {
  const { supabase } = await getMyCaregiver()
  const { error } = await supabase.rpc("accept_provider_agreement", { p_version: version })
  if (error) return { ok: false, message: error.message || SAVE_FAILED.message }
  refresh()
  redirect("/caregiver/payouts")
}

/** Asks the bank whose account this is, so the caregiver can confirm before saving. */
export async function checkBankAccount(input: BankDetailsInput): Promise<ActionResult & { accountName?: string }> {
  const parsed = bankDetailsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { caregiver } = await getMyCaregiver()
  if (caregiver.status !== "approved") return { ok: false, message: "You can add bank details once you are approved" }
  if (!paystackConfigured()) return { ok: false, message: "Payouts are not set up yet. Try again later." }
  try {
    const { accountName } = await resolveAccount(parsed.data.accountNumber, parsed.data.bankCode)
    return { ok: true, accountName }
  } catch {
    return { ok: false, fieldErrors: { accountNumber: "Your bank did not recognise this account. Check the number and bank." } }
  }
}

/**
 * Saves the payout account once: creates the Paystack transfer recipient Loving Keepers pays into (and,
 * in split-at-payment mode, the subaccount Paystack splits payments to), and keeps only the bank name
 * and last 4 digits.
 */
export async function saveBankDetails(input: BankDetailsInput): Promise<ActionResult> {
  const parsed = bankDetailsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) }
  const { session, caregiver } = await getMyCaregiver()
  if (caregiver.status !== "approved") return { ok: false, message: "You can add bank details once you are approved" }
  if (!caregiver.agreement_accepted_at) return { ok: false, message: "Accept the provider agreement first" }
  if (caregiver.paystack_subaccount_code || caregiver.paystack_recipient_code) {
    // Changing where money goes is checked by a person, to stop account takeovers redirecting pay.
    return { ok: false, message: "To change your bank details, contact our team." }
  }
  if (!paystackConfigured()) return { ok: false, message: "Payouts are not set up yet. Try again later." }

  try {
    const [banks, resolved] = await Promise.all([
      listBanks(),
      resolveAccount(parsed.data.accountNumber, parsed.data.bankCode),
    ])
    const bank = banks.find((b) => b.code === parsed.data.bankCode)
    if (!bank) return { ok: false, fieldErrors: { bankCode: "Choose your bank from the list" } }
    const [commission, mode] = await Promise.all([getSetting<{ hourly: number }>("commission_bps"), getSetting<string>("payment_mode")])
    const name = resolved.accountName || session.profile.full_name
    const { recipientCode } = await createTransferRecipient({ name, bankCode: bank.code, accountNumber: parsed.data.accountNumber, caregiverId: caregiver.id })
    const subaccountCode =
      mode === "split_at_payment"
        ? (
            await createSubaccount({
              businessName: name,
              bankCode: bank.code,
              accountNumber: parsed.data.accountNumber,
              defaultCommissionPercent: (commission?.hourly ?? 2000) / 100,
              email: session.profile.email,
              caregiverId: caregiver.id,
            })
          ).subaccountCode
        : null
    // Bank fields are protected from the browser, so server code writes them.
    const { error } = await createAdminClient()
      .from("caregivers")
      .update({
        paystack_recipient_code: recipientCode,
        ...(subaccountCode ? { paystack_subaccount_code: subaccountCode } : {}),
        bank_name: bank.name,
        account_last4: parsed.data.accountNumber.slice(-4),
      })
      .eq("id", caregiver.id)
      .is("paystack_recipient_code", null)
      .is("paystack_subaccount_code", null)
    if (error) return SAVE_FAILED
  } catch {
    return { ok: false, message: "Paystack could not set up your payout account. Check the details and try again." }
  }
  refresh()
  return { ok: true, message: "Your payout account is saved." }
}
