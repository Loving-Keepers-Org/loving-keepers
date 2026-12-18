"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { Select } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { applyBps, formatNaira } from "@/lib/money"

export type EstimatorRates = {
  services: { code: string; name: string; hourlyRateKobo: number; minHours: number; transportAtCost: boolean }[]
  packages: { code: string; name: string; priceKobo: number; specialNeedsUplift: boolean }[]
  areas: string[]
  feeBps: { local: number; international: number }
  specialNeedsUpliftBps: number
  careAssessmentFeeKobo: number
  minHours: number
}

const pct = (bps: number) => `${bps / 100}%`
const MAX_HOURS = 24

/**
 * Shows what a booking would cost from the live rate card. It is an estimate for planning: the
 * amount you pay is always calculated again on the server when you book.
 */
export function PriceEstimator({ rates, bookHref }: { rates: EstimatorRates; bookHref: string }) {
  const uid = useId()
  const [mode, setMode] = useState<"hourly" | "package">("hourly")
  const [serviceCode, setServiceCode] = useState(rates.services[0]?.code ?? "")
  const [packageCode, setPackageCode] = useState(rates.packages[0]?.code ?? "")
  const [hoursText, setHoursText] = useState("")
  const [card, setCard] = useState<"local" | "international">("local")
  const [specialNeeds, setSpecialNeeds] = useState(false)
  const [area, setArea] = useState("")

  const service = rates.services.find((s) => s.code === serviceCode)
  const pkg = rates.packages.find((p) => p.code === packageCode)
  const minHours = service ? Math.max(service.minHours, rates.minHours) : rates.minHours
  const typed = Number(hoursText)
  const hours = hoursText === "" ? minHours : typed
  const hoursError =
    mode === "hourly" && hoursText !== "" && (!Number.isInteger(typed) || typed < minHours || typed > MAX_HOURS)
      ? `Enter whole hours from ${minHours} to ${MAX_HOURS}`
      : null

  let amount = 0
  let label = ""
  if (mode === "hourly" && service && !hoursError) {
    amount = service.hourlyRateKobo * hours
    label = `${hours} hours of ${service.name.toLowerCase()}`
  } else if (mode === "package" && pkg) {
    const uplift = pkg.specialNeedsUplift && specialNeeds ? applyBps(pkg.priceKobo, rates.specialNeedsUpliftBps) : 0
    amount = pkg.priceKobo + uplift
    label = pkg.name + (uplift ? ", special-needs care" : "")
  }
  const feeBps = rates.feeBps[card]
  const fee = applyBps(amount, feeBps)
  const outsideArea = area === "elsewhere"
  const assessment = card === "international" || specialNeeds || serviceCode === "special_needs_companion"

  return (
    <div className="grid gap-8 rounded-xl bg-surface p-5 sm:p-8 lg:grid-cols-[1fr_1fr]">
      <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()} aria-describedby={`${uid}-note`}>
        <fieldset className="flex flex-col gap-2">
          <legend className="font-bold">How do you want to book?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["hourly", "By the hour"],
                ["package", "A shift, week or month"],
              ] as const
            ).map(([value, text]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 has-checked:border-foreground has-checked:bg-mist has-focus-visible:outline-3 has-focus-visible:outline-ring"
              >
                <input
                  type="radio"
                  name={`${uid}-mode`}
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="size-5 accent-[var(--text)]"
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === "hourly" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-service`} className="font-bold">
                Service
              </label>
              <Select id={`${uid}-service`} value={serviceCode} onChange={(e) => setServiceCode(e.target.value)}>
                {rates.services.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({formatNaira(s.hourlyRateKobo)} an hour)
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-hours`} className="font-bold">
                Hours
              </label>
              <p id={`${uid}-hours-hint`} className="text-base text-muted-foreground">
                At least {minHours} hours a booking.
              </p>
              <Input
                id={`${uid}-hours`}
                type="number"
                inputMode="numeric"
                min={minHours}
                max={MAX_HOURS}
                step={1}
                placeholder={String(minHours)}
                value={hoursText}
                onChange={(e) => setHoursText(e.target.value)}
                aria-invalid={hoursError ? true : undefined}
                aria-describedby={`${uid}-hours-hint${hoursError ? ` ${uid}-hours-error` : ""}`}
                className="max-w-40"
              />
              {hoursError && (
                <p id={`${uid}-hours-error`} className="text-base font-bold text-destructive">
                  {hoursError}
                </p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-package`} className="font-bold">
                Package
              </label>
              <Select id={`${uid}-package`} value={packageCode} onChange={(e) => setPackageCode(e.target.value)}>
                {rates.packages.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            {pkg?.specialNeedsUplift && rates.specialNeedsUpliftBps > 0 && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={specialNeeds}
                  onChange={(e) => setSpecialNeeds(e.target.checked)}
                  className="size-5 accent-[var(--text)]"
                />
                The care is for someone with special needs (+{pct(rates.specialNeedsUpliftBps)})
              </label>
            )}
          </>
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
                <dt>{label}</dt>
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
              {mode === "hourly" && service?.transportAtCost && <li>Transport to and from the appointment is added at cost.</li>}
              {assessment && (
                <li>
                  A one-time {formatNaira(rates.careAssessmentFeeKobo)} care assessment fee is paid before your first
                  booking and taken off its price.
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="mt-4 text-muted-foreground">Fix the hours to see the total.</p>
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
