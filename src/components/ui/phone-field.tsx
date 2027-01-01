"use client"

import * as React from "react"
import { Select } from "@base-ui/react/select"
import { Check, ChevronDown } from "lucide-react"
import { cn } from "cn"
import { ALL_DIAL, COMMON_DIAL, OTHER_DIAL, flag, joinPhone, splitPhone, type DialCountry } from "@/lib/dial-codes"

type FieldAria = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }

/**
 * A phone number as two parts in one box: the country (flag and code) from a list, then the
 * number itself. Hands back the whole number, like "+2348031234567". Pasting a number that starts
 * with + picks its country.
 */
export function PhoneField({
  value,
  onChange,
  defaultCountry = "NG",
  readOnly,
  ...aria
}: FieldAria & { value: string; onChange: (value: string) => void; defaultCountry?: string; readOnly?: boolean }) {
  const [country, setCountry] = React.useState<DialCountry>(() => splitPhone(value, defaultCountry).country)
  const [national, setNational] = React.useState(() => splitPhone(value, defaultCountry).national)

  // Follow changes made from outside (a saved draft loading), not our own.
  React.useEffect(() => {
    if (value !== joinPhone(country, national)) {
      const s = splitPhone(value, country.iso)
      setCountry(s.country)
      setNational(s.national)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function typeNumber(text: string) {
    if (text.trim().startsWith("+")) {
      const s = splitPhone(text, country.iso)
      setCountry(s.country)
      setNational(s.national)
      onChange(joinPhone(s.country, s.national))
      return
    }
    setNational(text)
    onChange(joinPhone(country, text))
  }

  function pickCountry(iso: string | null) {
    const c = ALL_DIAL.find((x) => x.iso === iso)
    if (!c) return
    setCountry(c)
    onChange(joinPhone(c, national))
  }

  const items = ALL_DIAL.map((c) => ({ value: c.iso, label: `${c.name} +${c.dial}` }))

  return (
    <div
      className={cn(
        "flex min-h-12 w-full items-stretch rounded-xl border border-input bg-surface transition-colors has-[input[type=tel]:read-only]:bg-mist hover:border-foreground focus-within:outline-3 focus-within:outline-offset-1 focus-within:outline-ring",
        aria["aria-invalid"] && "border-destructive",
      )}
    >
      <Select.Root items={items} value={country.iso} onValueChange={(v) => pickCountry(v as string | null)} modal={false} disabled={readOnly}>
        <Select.Trigger
          aria-label={`Country code: ${country.name} +${country.dial}`}
          className="lk-trigger flex shrink-0 items-center gap-1.5 rounded-l-xl border-r border-line pr-2.5 pl-3.5 text-base font-bold outline-none hover:bg-mist disabled:hover:bg-transparent data-popup-open:bg-mist"
        >
          <span aria-hidden className="text-xl leading-none">
            {flag(country.iso)}
          </span>
          <span className="tabular-nums">+{country.dial}</span>
          <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform duration-150 in-data-popup-open:rotate-180" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="z-50 outline-none">
            <Select.Popup className="w-[min(20rem,calc(100vw-2.5rem))] origin-(--transform-origin) rounded-2xl bg-surface p-1.5 shadow-[0_16px_40px_rgb(31_38_41/0.16)] ring-1 ring-line outline-none transition-[scale,opacity] duration-150 data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0">
              <Select.List className="max-h-[min(22rem,var(--available-height))] overflow-y-auto overscroll-contain">
                <CountryGroup label="Most used" countries={COMMON_DIAL} />
                <Select.Separator className="mx-3 my-1.5 h-px bg-line" />
                <CountryGroup label="All countries" countries={OTHER_DIAL} />
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>

      <input
        {...aria}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={country.example ?? "Phone number"}
        value={national}
        readOnly={readOnly}
        onChange={(e) => typeNumber(e.target.value)}
        className="min-w-0 flex-1 rounded-r-xl bg-transparent px-3.5 text-base tabular-nums outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}

function CountryGroup({ label, countries }: { label: string; countries: DialCountry[] }) {
  return (
    <Select.Group>
      <Select.GroupLabel className="px-3 pt-2 pb-1 text-sm font-bold text-muted-foreground">{label}</Select.GroupLabel>
      {countries.map((c) => (
        <Select.Item
          key={c.iso}
          value={c.iso}
          className="flex min-h-11 cursor-default items-center gap-3 rounded-xl px-3 py-2 outline-none select-none data-highlighted:bg-mist data-selected:font-bold"
        >
          <span aria-hidden className="text-xl leading-none">
            {flag(c.iso)}
          </span>
          <Select.ItemText className="min-w-0 flex-1 truncate">{c.name}</Select.ItemText>
          <span className="shrink-0 text-muted-foreground tabular-nums">+{c.dial}</span>
          <Select.ItemIndicator className="shrink-0 text-accent">
            <Check aria-hidden className="size-4" />
          </Select.ItemIndicator>
        </Select.Item>
      ))}
    </Select.Group>
  )
}
