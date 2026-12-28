import type { Metadata } from "next"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { CancelRequest } from "@/components/family/request-actions"
import { Shortlist, type ShortlistProfile } from "@/components/family/shortlist"
import { SIGNED_URL_SECONDS } from "@/lib/caregiver/data"
import { FormMessage } from "@/components/ui/field"
import { getFamily } from "@/lib/family/data"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { REQUEST_STATUS_LABEL, WEEKDAYS } from "@/lib/validation/family"

export const metadata: Metadata = { title: "Your care request | Loving Keepers" }

const NEXT_STEP: Record<keyof typeof REQUEST_STATUS_LABEL, string> = {
  requested:
    "A coordinator reads your request, checks which caregivers are free and suitable, and phones them to confirm. You then get 1 to 3 caregiver profiles to choose from.",
  shortlisted:
    "A coordinator rang each of these caregivers and they are free for your times. Choose the one you would like. Their surname and phone number are shared once the booking is paid.",
  booked: "You chose your caregiver. Next, you pay to confirm the booking.",
  no_match: "We could not find a suitable caregiver for this request.",
  cancelled: "This request was cancelled. Nothing was charged.",
}

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ sent?: string }>
}) {
  const [{ id }, { sent }] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase } = await getFamily()
  const { data: r } = await supabase
    .from("booking_requests")
    .select("*, services(name), packages:package_code(name), care_recipients(name)")
    .eq("id", id)
    .maybeSingle()
  if (!r) notFound()

  let recipientName: string | undefined = r.care_recipients?.name
  if (!recipientName) {
    // A care circle member can't read the recipient's record; the circle gives the name.
    const { data: circles } = await supabase.rpc("my_care_circles")
    recipientName = circles?.find((c) => c.care_recipient_id === r.care_recipient_id)?.recipient_name
  }
  const rule = r.schedule_rule as { weekdays?: number[]; hours_per_day?: number } | null
  const days = rule?.weekdays ? WEEKDAYS.filter((d) => rule.weekdays!.includes(d.value)).map((d) => d.label) : []
  const open = r.status === "requested" || r.status === "shortlisted"
  const { data: booking } =
    r.status === "booked"
      ? await supabase.from("bookings").select("id, status").eq("request_id", r.id).neq("status", "cancelled").maybeSingle()
      : { data: null }

  let profiles: ShortlistProfile[] = []
  if (r.status === "shortlisted" || r.status === "booked") {
    const { data: rows } = await supabase.rpc("request_shortlist", { p_request_id: r.id })
    const visible = (rows ?? []).filter((row) => r.status === "shortlisted" || row.chosen)
    profiles = await Promise.all(
      visible.map(async (row) => ({
        id: row.shortlist_id,
        firstName: row.first_name,
        photoUrl: row.photo_path
          ? ((await supabase.storage.from("caregiver-photos").createSignedUrl(row.photo_path, SIGNED_URL_SECONDS)).data?.signedUrl ?? null)
          : null,
        services: row.services,
        yearsExperience: row.years_experience,
        languages: row.languages,
        bio: row.bio,
        rating: row.rating === null ? null : Number(row.rating),
        reviewCount: row.review_count,
        chosen: row.chosen,
      })),
    )
  }

  return (
    <>
      <Link href="/family" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to your dashboard
      </Link>
      <h1 className="mt-2 text-3xl">
        {r.services?.name ?? r.service_code} for {recipientName ?? "your relative"}
      </h1>
      {sent && (
        <div className="mt-4">
          <FormMessage tone="info">
            Thank you for contacting Loving Keepers. Your care request has been received. Our team will review the information and contact you about the next steps.
            You have not been charged.
          </FormMessage>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-8">
        <Panel title={REQUEST_STATUS_LABEL[r.status]}>
          <p>{r.status === "no_match" && r.no_match_reason ? `${NEXT_STEP.no_match} ${r.no_match_reason}` : NEXT_STEP[r.status]}</p>
          {booking && (
            <Link
              href={`/family/bookings/${booking.id}`}
              className={cn(buttonVariants(), "mt-4")}
            >
              {booking.status === "awaiting_payment" ? "Review and pay" : "See the booking"}
            </Link>
          )}
        </Panel>

        {profiles.length > 0 && (
          <section aria-labelledby="shortlist-heading">
            <h2 id="shortlist-heading" className="mb-4 text-2xl">
              {r.status === "shortlisted" ? `Caregivers for ${recipientName ?? "your relative"}` : "Your caregiver"}
            </h2>
            <Shortlist profiles={profiles} open={r.status === "shortlisted"} />
          </section>
        )}

        <Panel title="What you asked for">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            {r.packages?.name && (
              <>
                <dt className="font-bold">Package</dt>
                <dd>{r.packages.name}</dd>
              </>
            )}
            <dt className="font-bold">Starts</dt>
            <dd>{lagosDateTime(r.start_at)}</dd>
            <dt className="font-bold">Until</dt>
            <dd>{lagosDateTime(r.end_at)}</dd>
            {days.length > 0 ? (
              <>
                <dt className="font-bold">Days</dt>
                <dd>
                  {days.join(", ")}, {rule?.hours_per_day} hours a day
                </dd>
              </>
            ) : (
              <>
                <dt className="font-bold">Hours</dt>
                <dd>{Number(r.hours)}</dd>
              </>
            )}
            <dt className="font-bold">Care price</dt>
            <dd>
              {formatNaira(Number(r.quoted_service_kobo))}
              <span className="block text-base text-muted-foreground">
                The payment and protection fee is added when you pay. The final amount is shown before you pay.
              </span>
            </dd>
            <dt className="font-bold">Help with</dt>
            <dd className="whitespace-pre-line">{r.duties || "Not given"}</dd>
            {r.notes && (
              <>
                <dt className="font-bold">Notes</dt>
                <dd className="whitespace-pre-line">{r.notes}</dd>
              </>
            )}
          </dl>
        </Panel>

        {open && <CancelRequest id={r.id} />}
      </div>
    </>
  )
}
