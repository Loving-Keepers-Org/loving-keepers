"use server"

import { redirect } from "next/navigation"
import { initializeTransaction, paystackConfigured } from "@/lib/paystack/client"
import { createAdminClient } from "@/lib/supabase/admin"
import type { ActionResult } from "@/lib/validation/auth"

const TOKEN = /^[0-9a-f]{64}$/

/**
 * Starts paying a placement fee from the link the family was emailed. The amount comes from the
 * enquiry in the database; the placement is confirmed later, only by the verified webhook.
 */
export async function startPlacementCheckout(token: string, acceptedTerms: boolean): Promise<ActionResult> {
  if (!TOKEN.test(token)) return { ok: false, message: "This payment link is not valid. Ask the coordinator for a new one." }
  if (!acceptedTerms) return { ok: false, fieldErrors: { terms: "Tick the box to agree to the placement terms" } }
  if (!paystackConfigured()) return { ok: false, message: "Payments are not switched on yet. Please try again later." }
  const db = createAdminClient()
  const { data, error } = await db.rpc("prepare_placement_checkout", { p_token: token }).single()
  if (error || !data) return { ok: false, message: error?.code === "P0001" || error?.code === "P0002" ? error.message : "That did not go through. Try again in a minute." }

  let url: string
  try {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"
    const res = await initializeTransaction({
      email: data.payer_email,
      amountKobo: Number(data.amount_kobo),
      reference: data.reference,
      callbackUrl: `${site}/placement/pay/${token}?paying=1`,
      metadata: { placement_enquiry_id: data.enquiry_id },
    })
    url = res.authorizationUrl
  } catch (e) {
    console.error("Paystack initialize failed (placement)", e instanceof Error ? e.message : e)
    return { ok: false, message: "Paystack could not start the payment. Nothing was charged. Try again in a minute." }
  }
  redirect(url)
}
