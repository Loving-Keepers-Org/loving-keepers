import type { Metadata } from "next"
import Link from "next/link"
import { AdminNav } from "@/components/admin/admin-nav"
import { ResolveFlag } from "@/components/admin/money-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { formatNaira } from "@/lib/money"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Money | Loving Keepers admin" }

const FLAG_TEXT: Record<string, string> = {
  missing_payment: "Paystack has a successful payment that we have not recorded",
  amount_mismatch: "Paystack's amount differs from what we asked for",
  not_in_paystack: "We recorded a payment that Paystack does not list",
  card_country: "The card's country does not match the fee charged",
  extra_payment: "Money came in for a booking that was no longer waiting for payment",
  refund_failed: "Paystack refused or failed a refund",
}

export default async function MoneyPage() {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const supabase = await createClient()
  const [{ data: flags, error }, { data: payouts }] = await Promise.all([
    supabase.from("reconciliation_flags").select("*").is("resolved_at", null).order("created_at", { ascending: false }).limit(200),
    supabase.from("payouts").select("status, amount_kobo, held_kobo").in("status", ["pending", "eligible", "on_hold"]),
  ])
  const sum = (s: string) => (payouts ?? []).filter((p) => p.status === s).reduce((t, p) => t + p.amount_kobo, 0)
  const held = (payouts ?? []).reduce((t, p) => t + p.held_kobo, 0)

  return (
    <>
      <AdminNav current="money" />
      <h1 className="text-3xl">Money</h1>
      <div className="mt-8 flex flex-col gap-8">
        <Panel title="Caregiver payouts">
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2">
            <dt>Not yet due (care not finished, or within 24 hours)</dt>
            <dd className="text-right tabular-nums">{formatNaira(sum("pending"))}</dd>
            <dt>Due</dt>
            <dd className="text-right tabular-nums">{formatNaira(sum("eligible"))}</dd>
            <dt>On hold for a problem</dt>
            <dd className="text-right tabular-nums">{formatNaira(held)}</dd>
          </dl>
        </Panel>

        <section aria-labelledby="flags-heading">
          <h2 id="flags-heading" className="text-2xl">
            Checks against Paystack
          </h2>
          <p className="mt-2 text-muted-foreground">
            Every morning the last two days of Paystack payments are compared with ours. Anything that does not match is listed here until someone
            resolves it.
          </p>
          {error ? (
            <p role="alert" className="mt-4 font-bold text-destructive">
              The list could not be loaded. Refresh the page.
            </p>
          ) : !flags?.length ? (
            <p className="mt-4 rounded-xl bg-card p-6 text-muted-foreground">Nothing to check.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-4">
              {flags.map((f) => (
                <li key={f.id} className="flex flex-col gap-3 rounded-xl bg-card p-5 ring-1 ring-border">
                  <p className="text-lg font-bold">{FLAG_TEXT[f.kind] ?? f.kind}</p>
                  <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
                    <dt className="font-bold">Raised</dt>
                    <dd>{lagosDateTime(f.created_at)}</dd>
                    {f.paystack_reference && (
                      <>
                        <dt className="font-bold">Reference</dt>
                        <dd className="break-all">{f.paystack_reference}</dd>
                      </>
                    )}
                    {f.booking_id && (
                      <>
                        <dt className="font-bold">Booking</dt>
                        <dd>
                          <Link href={`/admin/bookings/${f.booking_id}`} className="underline underline-offset-4">
                            Open the booking
                          </Link>
                        </dd>
                      </>
                    )}
                    <dt className="font-bold">Details</dt>
                    <dd className="break-all font-mono text-base">{JSON.stringify(f.details)}</dd>
                  </dl>
                  <ResolveFlag flagId={f.id} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
