import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { AgreementAccept } from "@/components/caregiver/agreement-accept"
import { FormMessage } from "@/components/ui/field"
import { getMyCaregiver, getSetting } from "@/lib/caregiver/data"
import { AGREEMENTS } from "@/content/provider-agreement"

export const metadata: Metadata = { title: "Provider agreement | Loving Keepers" }

type Rule = { min_hours_before: number; caregiver_share_bps: number }

export default async function AgreementPage() {
  const { caregiver } = await getMyCaregiver()
  if (caregiver.status !== "approved") redirect("/caregiver")

  const [version, commission, payoutDelay, cancellation, reliability] = await Promise.all([
    getSetting<string>("agreement_version"),
    getSetting<{ hourly: number; monthly: number }>("commission_bps"),
    getSetting<number>("payout_delay_hours"),
    getSetting<{ family: Rule[] }>("cancellation_rules"),
    getSetting<{ strikes_to_suspend: number; window_days: number }>("reliability"),
  ])
  const agreement = version ? AGREEMENTS[version] : undefined
  if (!version || !agreement) {
    return <FormMessage tone="error">The agreement is being updated. Check back soon.</FormMessage>
  }

  const share = (minHours: number) =>
    (cancellation?.family.find((r) => r.min_hours_before === minHours)?.caregiver_share_bps ?? 0) / 100
  const sections = agreement.sections({
    commissionShortPercent: (commission?.hourly ?? 0) / 100,
    commissionMonthlyPercent: (commission?.monthly ?? 0) / 100,
    payoutDelayHours: payoutDelay ?? 24,
    lateCancelSharePercent: share(5),
    veryLateCancelSharePercent: share(0),
    strikesToSuspend: reliability?.strikes_to_suspend ?? 3,
    strikeWindowDays: reliability?.window_days ?? 90,
  })
  const accepted = caregiver.agreement_version === version && caregiver.agreement_accepted_at

  return (
    <>
      <h1 className="text-3xl">Independent Service Provider Agreement</h1>
      <p className="mt-3 text-muted-foreground">Version {version}</p>
      {agreement.draft && (
        <div className="mt-6">
          <FormMessage tone="info">
            This is a draft summary while the final agreement is prepared. You will be asked to accept the final version
            before your first booking.
          </FormMessage>
        </div>
      )}
      <div className="mt-8 flex flex-col gap-8">
        <Panel>
          <div className="flex max-w-[65ch] flex-col gap-6">
            {sections.map((s) => (
              <section key={s.heading}>
                <h2 className="text-xl">{s.heading}</h2>
                {s.body.map((p) => (
                  <p key={p} className="mt-2">
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </Panel>
        <Panel>
          {accepted ? (
            <p>
              You accepted this version on{" "}
              {new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Lagos" }).format(
                new Date(caregiver.agreement_accepted_at!),
              )}
              .
            </p>
          ) : (
            <AgreementAccept version={version} />
          )}
        </Panel>
      </div>
    </>
  )
}
