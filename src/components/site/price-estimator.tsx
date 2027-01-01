"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { cn } from "cn"
import { Select } from "@/components/ui/select"
import { applyBps, formatNaira } from "@/lib/money"
import { PACKAGE_KINDS, PACKAGE_KIND_LABEL, PACKAGE_PER, type PackageKind } from "@/lib/packages"
import { includesSpecialNeeds } from "@/lib/care-packages"

export type EstimatorRates = {
  services: { code: string; name: string; transportAtCost: boolean }[]
  packages: { code: string; name: string; kind: PackageKind; priceKobo: number; specialNeedsUplift: boolean; serviceCode?: string | null }[]
  areas: string[]
  feeBps: { local: number; international: number }
  specialNeedsUpliftBps: number
  careAssessmentFeeKobo: number
}

const pct = (bps: number) => `${bps / 100}%`

/**
 * Shows what daily, weekly or monthly care would cost from the live rate card. It is an estimate
 * for planning: the amount you pay is always calculated again on the server when you book.
 */
export function PriceEstimator({ rates, bookHref }: { rates: EstimatorRates; bookHref: string }) {
  const uid = useId()
  const [serviceCode, setServiceCode] = useState(rates.services[0]?.code ?? "")
  const forService = rates.packages.filter((p) => !p.serviceCode || p.serviceCode === serviceCode)
  // Only the kinds this service offers; if the chosen kind isn't one of them, the first is used.
  const kinds = PACKAGE_KINDS.filter((k) => forService.some((p) => p.kind === k))
  const [chosenKind, setKind] = useState<PackageKind>(kinds[0] ?? "shift")
  const kind = kinds.includes(chosenKind) ? chosenKind : (kinds[0] ?? "shift")
  const offered = forService.filter((p) => p.kind === kind)
  const [packageCode, setPackageCode] = useState(offered[0]?.code ?? "")
  const [card, setCard] = useState<"local" | "international">("local")
  const [specialNeeds, setSpecialNeeds] = useState(false)
  const [area, setArea] = useState("")

  const service = rates.services.find((s) => s.code === serviceCode)
  // Changing daily/weekly/monthly or the service falls back to the first plan still offered.
  const pkg = offered.find((p) => p.code === packageCode) ?? offered[0]

  let amount = 0
  let label = ""
  if (pkg) {
    const uplift = pkg.specialNeedsUplift && specialNeeds ? applyBps(pkg.priceKobo, rates.specialNeedsUpliftBps) : 0
    amount = pkg.priceKobo + uplift
    label = pkg.name + (uplift ? ", special-needs care" : "")
  }
  const feeBps = rates.feeBps[card]
  const fee = applyBps(amount, feeBps)
  const outsideArea = area === "elsewhere"
  const assessment = card === "international" || specialNeeds || includesSpecialNeeds(serviceCode)

  return (
    <div className="grid gap-8 rounded-xl bg-surface p-5 sm:p-8 lg:grid-cols-[1fr_1fr]">
      <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()} aria-describedby={`${uid}-note`}>
        <div className="float-field" data-float="auto">
          <label htmlFor={`${uid}-service`} className="float-label">
            Service
          </label>
          <Select id={`${uid}-service`} value={serviceCode} onChange={(e) => setServiceCode(e.target.value)}>
            {rates.services.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="font-bold">Daily, weekly or monthly?</legend>
          <div className={cn("grid gap-2", kinds.length === 1 ? "grid-cols-1" : kinds.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
            {kinds.map((value) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 has-checked:border-foreground has-checked:bg-mist has-focus-visible:outline-3 has-focus-visible:outline-ring"
              >
                <input
                  type="radio"
                  name={`${uid}-kind`}
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="size-5 accent-[var(--text)]"
                />
                {PACKAGE_KIND_LABEL[value]}
              </label>
            ))}
          </div>
        </fieldset>

        {offered.length > 1 && (
          <div className="float-field" data-float="auto">
            <label htmlFor={`${uid}-package`} className="float-label">
              Plan
            </label>
            <Select id={`${uid}-package`} value={pkg?.code ?? ""} onChange={(e) => setPackageCode(e.target.value)}>
              {offered.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        {pkg?.specialNeedsUplift && rates.specialNeedsUpliftBps > 0 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={specialNeeds} onChange={(e) => setSpecialNeeds(e.target.checked)} className="size-5 accent-[var(--text)]" />
            The care is for someone with special needs (+{pct(rates.specialNeedsUpliftBps)})
          </label>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="font-bold">Where is your card from?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["local", "Nigeria"],
                ["international", "Outside Nigeria"],
              ] as const
            ).map(([value, text]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 has-checked:border-foreground has-checked:bg-mist has-focus-visible:outline-3 has-focus-visible:outline-ring"
              >
                <input
                  type="radio"
                  name={`${uid}-card`}
                  value={value}
                  checked={card === value}
                  onChange={() => setCard(value)}
                  className="size-5 accent-[var(--text)]"
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>

        {rates.areas.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-area`} className="font-bold">
              Check availability in your area
            </label>
            <Select id={`${uid}-area`} value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Choose the area</option>
              {rates.areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
              <option value="elsewhere">Somewhere else</option>
            </Select>
            <div role="status" className="text-base text-muted-foreground">
              {outsideArea && "We don’t cover this area yet. You can still use this estimate for planning."}
            </div>
          </div>
        )}
      </form>

      <div className="flex flex-col rounded-md bg-mist p-5 sm:p-6" aria-live="polite">
        <h3 className="text-xl">Your estimate</h3>
        {amount > 0 ? (
          <>
            <dl className="mt-4 flex flex-col gap-3">
              <div className="flex justify-between gap-4">
                <dt>
                  {label}
                  {pkg && <span className="block text-base text-muted-foreground">{PACKAGE_PER[pkg.kind].replace(/^a /, "Per ")}</span>}
                </dt>
                <dd className="font-bold tabular-nums">{formatNaira(amount)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Payment and protection fee ({pct(feeBps)})</dt>
                <dd className="font-bold tabular-nums">{formatNaira(fee)}</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-md bg-surface px-3 py-2 text-xl">
                <dt className="font-bold">Total</dt>
                <dd className="font-heading font-extrabold tabular-nums">{formatNaira(amount + fee)}</dd>
              </div>
            </dl>
            <ul className="mt-4 flex list-disc flex-col gap-1 pl-5 text-base text-muted-foreground">
              {service?.transportAtCost && <li>Transport to and from appointments is added at cost.</li>}
              {assessment && (
                <li>
                  A one-time {formatNaira(rates.careAssessmentFeeKobo)} care assessment fee is paid before your first
                  booking and taken off its price.
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="mt-4 text-muted-foreground">There is no plan for this service yet. Message us and we will price it for you.</p>
        )}
        <p id={`${uid}-note`} className="mt-4 text-base text-muted-foreground">
          This is an estimate from today&apos;s prices. You see the exact amount before you pay.
        </p>
        <Link
          href={bookHref}
          className="mt-auto inline-flex min-h-11 items-center justify-center self-start whitespace-nowrap rounded-md bg-primary px-5 font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-accent-hover active:translate-y-px max-lg:mt-5 lg:mt-6"
        >
          Book care
        </Link>
      </div>
    </div>
  )
}
