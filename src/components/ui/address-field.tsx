"use client"

import * as React from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { MapPin } from "lucide-react"
import { cn } from "cn"
import type { AddressSuggestion } from "@/lib/address/suggest"

type FieldAria = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }

/**
 * An address box that suggests addresses in Nigeria as you type (through /api/address). Suggestions
 * only help: any text can be typed and kept. Choosing one fills the box and reports the place, so
 * the form can set the area and keep its position on the map.
 */
export function AddressField({
  value,
  onChange,
  onPick,
  near,
  placeholder = "Enter the street or estate and city",
  ...aria
}: FieldAria & {
  value: string
  onChange: (text: string) => void
  onPick: (s: AddressSuggestion) => void
  /** The chosen LGA's id: suggestions then come from inside it. */
  near?: string
  placeholder?: string
}) {
  const [items, setItems] = React.useState<AddressSuggestion[]>([])
  const [status, setStatus] = React.useState<"idle" | "loading" | "empty" | "off" | "error">("idle")
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const inflight = React.useRef<AbortController | null>(null)
  const off = React.useRef(false)
  const box = React.useRef<HTMLDivElement>(null)

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      inflight.current?.abort()
    },
    [],
  )

  function search(q: string) {
    if (timer.current) clearTimeout(timer.current)
    inflight.current?.abort()
    if (off.current) return
    if (q.trim().length < 3) {
      setItems([])
      setStatus("idle")
      return
    }
    setStatus("loading")
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController()
      inflight.current = ctrl
      try {
        const res = await fetch(`/api/address?q=${encodeURIComponent(q.trim())}${near ? `&area=${near}` : ""}`, { signal: ctrl.signal })
        const body = (await res.json()) as { enabled: boolean; suggestions: AddressSuggestion[] }
        if (ctrl.signal.aborted) return
        if (!body.enabled) {
          off.current = true
          setStatus("off")
          setItems([])
          return
        }
        setItems(body.suggestions)
        setStatus(!res.ok ? "error" : body.suggestions.length ? "idle" : "empty")
      } catch {
        if (!ctrl.signal.aborted) setStatus("error")
      }
    }, 250)
  }

  const message =
    status === "loading" && items.length === 0
      ? "Looking up addresses…"
      : status === "empty"
        ? "No match found. Type the full address and carry on."
        : status === "error"
          ? "Suggestions are not available just now. Type the full address."
          : null

  return (
    <Autocomplete.Root
      items={items}
      value={value}
      filter={null}
      itemToStringValue={(s: AddressSuggestion) => s.text}
      onValueChange={(text, details) => {
        onChange(text)
        if (details.reason === "item-press") {
          const picked = items.find((s) => s.text === text)
          if (picked) onPick(picked)
          setItems([])
          setStatus("idle")
          return
        }
        search(text)
      }}
    >
      <div
        ref={box}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-xl border border-input bg-surface px-4 transition-colors hover:border-foreground focus-within:outline-3 focus-within:outline-offset-1 focus-within:outline-ring",
          aria["aria-invalid"] && "border-destructive",
        )}
      >
        <Autocomplete.Input
          {...aria}
          autoComplete="street-address"
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted-foreground"
        />
      </div>

      <Autocomplete.Portal hidden={items.length === 0 && !message}>
        <Autocomplete.Positioner anchor={box} sideOffset={6} align="start" className="z-50 outline-none">
          <Autocomplete.Popup
            aria-busy={status === "loading" || undefined}
            className="w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-2xl bg-surface p-1.5 shadow-[0_16px_40px_rgb(31_38_41/0.16)] ring-1 ring-line outline-none transition-[scale,opacity] duration-150 data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0"
          >
            <Autocomplete.Status>{message && <p className="px-3 py-2.5 text-base text-muted-foreground">{message}</p>}</Autocomplete.Status>
            <Autocomplete.List className="max-h-[min(20rem,var(--available-height))] overflow-y-auto overscroll-contain">
              {(s: AddressSuggestion) => (
                <Autocomplete.Item
                  key={s.id}
                  value={s}
                  className="flex min-h-12 cursor-default items-start gap-3 rounded-xl px-3 py-2.5 outline-none select-none data-highlighted:bg-mist"
                >
                  <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block font-bold leading-snug">{s.line1}</span>
                    {s.line2 && <span className="block text-sm text-muted-foreground">{s.line2}</span>}
                  </span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
            {items.length > 0 && <p className="px-3 pt-1.5 pb-1 text-xs text-muted-foreground">Suggestions by Geoapify, © OpenStreetMap contributors</p>}
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
