import type { Metadata } from "next"
import { Band, Lift } from "@/components/portal/band"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { BankDetailsForm } from "@/components/caregiver/bank-details-form"
import { FormMessage } from "@/components/ui/field"
import { getMyCaregiver } from "@/lib/caregiver/data"
import { listBanks, paystackConfigured } from "@/lib/paystack/client"

export const metadata: Metadata = { title: "Payout account | Loving Keepers" }

export default async function PayoutsPage() {
  const { caregiver } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")

  let body: React.ReactNode
  if (!caregiver.agreement_accepted_at) {
    body = (
      <p>
        First, <Link className="underline underline-offset-4" href="/caregiver/agreement">read and accept the provider agreement</Link>.
      </p>
    )
  } else if (caregiver.paystack_subaccount_code || caregiver.paystack_recipient_code) {
    body = (
      <>
        <p>
          We pay you into your <strong>{caregiver.bank_name}</strong> account ending <strong>{caregiver.account_last4}</strong>.
        </p>
        <p className="mt-3 text-muted-foreground">To change it, contact our team. We check changes by phone to keep your pay safe.</p>
      </>
    )
  } else if (!paystackConfigured()) {
    body = <FormMessage tone="info">Payout accounts open soon. We will let you know when you can add yours.</FormMessage>
  } else {
    const banks = await listBanks().catch(() => null)
    body = banks ? (
      <BankDetailsForm banks={banks} />
    ) : (
      <FormMessage tone="error">We could not load the list of banks. Refresh the page to try again.</FormMessage>
    )
  }

  return (
    <>
      <Band title="Payout account">
        <p className="mt-1 max-w-2xl text-white/75">
          Where we send your pay. We keep only the bank name and the last 4 digits; your full account number stays with Paystack.
        </p>
      </Band>
      <Lift>
        <Panel>{body}</Panel>
      </Lift>
    </>
  )
}
