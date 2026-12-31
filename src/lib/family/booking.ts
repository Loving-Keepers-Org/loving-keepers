import "server-only"
import { getFamily } from "@/lib/family/data"
import { SIGNED_URL_SECONDS } from "@/lib/caregiver/data"
import type { Database } from "@/lib/supabase/database.types"

export type BookingStatus = Database["public"]["Enums"]["booking_status"]

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  awaiting_payment: "Waiting for payment",
  confirmed: "Booking confirmed",
  in_progress: "Care in progress",
  review_window: "Care finished",
  issue_raised: "We are looking into a problem",
  completed: "Completed",
  cancelled: "Cancelled",
}

export const PAYMENT_STATUS_LABEL: Record<Database["public"]["Enums"]["payment_status"], string> = {
  initialized: "Started, not paid",
  paid: "Paid",
  failed: "Did not go through",
  refunded: "Refunded",
  partially_refunded: "Part refunded",
}

export const REFUND_STATUS_LABEL: Record<Database["public"]["Enums"]["refund_status"], string> = {
  pending: "Being sent",
  processed: "Sent back",
  failed: "Failed, a coordinator is fixing it",
}

/** Everything the family booking and receipt pages show. Row level security decides what comes back. */
export async function getBookingView(id: string) {
  const { supabase } = await getFamily()
  const { data: b } = await supabase
    .from("bookings")
    .select("*, booking_requests(service_code, is_diaspora, services(name)), care_recipients(name)")
    .eq("id", id)
    .maybeSingle()
  if (!b) return null

  const [{ data: payments }, { data: cg }, { data: feeSetting }, { data: visits }, { data: numbers }, { data: issues }, { data: review }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, paystack_reference, amount_kobo, fee_kobo, international_fee, status, channel, paid_at, created_at, confirms_booking, refunds(id, amount_kobo, status, created_at, kind)")
      .eq("booking_id", id)
      .order("created_at"),
    supabase.rpc("booking_caregiver", { p_booking_id: id }).maybeSingle(),
    supabase.from("settings").select("value").eq("key", "family_fee_bps").maybeSingle(),
    supabase.from("visits").select("id, check_in_at, check_out_at, caregiver_note").eq("booking_id", id).order("check_in_at"),
    supabase.rpc("contact_numbers").maybeSingle(),
    supabase.rpc("booking_issues", { p_booking_id: id }),
    supabase.from("reviews").select("rating, comment, created_at").eq("booking_id", id).maybeSingle(),
  ])

  const visitLogs = await supabase
    .from("visit_logs")
    .select("visit_id, tasks, ate, drank, mood, medicine, changed, change_details, summary, follow_up, had_incident")
    .eq("booking_id", id)
  const incidentReports = await supabase
    .from("incident_reports")
    .select("issue_id, visit_id, category, occurred_at, location, what_happened, injured, injury_details, action_taken, told, witnesses, created_at")
    .eq("booking_id", id)
    .order("occurred_at")

  let recipientName: string | undefined = b.care_recipients?.name
  if (!recipientName) {
    const { data: circles } = await supabase.rpc("my_care_circles")
    recipientName = circles?.find((c) => c.care_recipient_id === b.care_recipient_id)?.recipient_name
  }
  const photoUrl = cg?.photo_path
    ? ((await supabase.storage.from("caregiver-photos").createSignedUrl(cg.photo_path, SIGNED_URL_SECONDS)).data?.signedUrl ?? null)
    : null
  const fees = (feeSetting?.value ?? {}) as { local?: number; international?: number }

  return {
    booking: b,
    serviceName: b.booking_requests?.services?.name ?? b.booking_requests?.service_code ?? "Care",
    isDiaspora: b.booking_requests?.is_diaspora ?? false,
    recipientName: recipientName ?? "your relative",
    caregiver: cg ? { firstName: cg.first_name, fullName: cg.full_name, phone: cg.phone, photoUrl } : null,
    payments: (payments ?? []).filter((p) => p.status !== "initialized"),
    visits: visits ?? [],
    visitLogs: visitLogs.data ?? [],
    incidentReports: incidentReports.data ?? [],
    issues: issues ?? [],
    review,
    coordinatorPhone: numbers?.coordinator_phone ?? null,
    emergencyNumber: numbers?.emergency_number ?? "112",
    feeBps: { local: Number(fees.local ?? 0), international: Number(fees.international ?? 0) },
  }
}
