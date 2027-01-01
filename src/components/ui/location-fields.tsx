"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { MapPin } from "lucide-react"
import { AddressField } from "@/components/ui/address-field"
import { Field } from "@/components/ui/field"
import { Dropdown } from "@/components/ui/pickers"
import { statesOf, type AreaOption } from "@/lib/area-options"

const PinMap = dynamic(() => import("@/components/ui/pin-map").then((m) => m.PinMap), {
  ssr: false,
  loading: () => <div className="h-52 w-full animate-pulse rounded-2xl bg-mist sm:h-60" />,
})

export type StreetProps = {
  value: string
  onChange: (text: string) => void
  lat: number | null
  lng: number | null
  /** The pin: set from a chosen suggestion or by moving it on the map; null when the street was retyped. */
  onPlace: (lat: number | null, lng: number | null) => void
  label?: string
  hint?: string
}

/**
 * Where someone is, without free text: the state, then one of its local government areas (both
 * dropdowns), then, when asked for, the street with suggestions from inside that LGA and a map pin to
 * confirm the spot. The map shows only when the site has a map key.
 */
export function LocationFields({
  idPrefix = "",
  areas,
  areaId,
  onAreaChange,
  street,
  map,
  errors,
  lgaLabel = "Local government area",
  lgaHint,
  children,
}: {
  idPrefix?: string
  areas: AreaOption[]
  areaId: string
  onAreaChange: (id: string) => void
  street?: StreetProps
  map: boolean
  errors?: { state?: string; areaId?: string; address?: string }
  lgaLabel?: string
  lgaHint?: string
  /** Shown under the LGA, e.g. a note that it is not open yet. */
  children?: React.ReactNode
}) {
  const area = areas.find((a) => a.id === areaId)
  const [state, setState] = React.useState(area?.state ?? "")
  React.useEffect(() => {
    if (area && area.state !== state) setState(area.state)
  }, [area, state])
  const states = React.useMemo(() => statesOf(areas), [areas])
  const lgas = areas.filter((a) => a.state === state)
  const [picked, setPicked] = React.useState<string | null>(null)
  const [placing, setPlacing] = React.useState(false)

  function chooseArea(id: string) {
    onAreaChange(id)
    setPlacing(false)
    if (street && id !== areaId && street.lat != null) {
      setPicked(null)
      street.onPlace(null, null)
    }
  }

  const showMap = map && street && area && (street.lat != null || placing)

  return (
    <div className="flex flex-col gap-5">
      <Field id={`${idPrefix}state`} label="State" error={errors?.state}>
        {(a) => (
          <Dropdown
            {...a}
            value={state}
            onChange={(s) => {
              setState(s)
              if (area && area.state !== s) chooseArea("")
            }}
            options={states.map((s) => ({ value: s, label: s }))}
          />
        )}
      </Field>
      <Field id={`${idPrefix}areaId`} label={lgaLabel} hint={state ? lgaHint : "Choose the state first."} error={errors?.areaId}>
        {(a) => (
          <Dropdown {...a} value={state ? areaId : ""} onChange={chooseArea} options={lgas.map((l) => ({ value: l.id, label: l.name }))} />
        )}
      </Field>
      {children}

      {street && (
        <>
          <Field id={`${idPrefix}address`} label={street.label ?? "Street address"} hint={street.hint} error={errors?.address}>
            {(a) => (
              <AddressField
                {...a}
                near={areaId || undefined}
                placeholder=" "
                value={street.value}
                onChange={(text) => {
                  street.onChange(text)
                  // Typed over a chosen suggestion: keep its pin only while its street is still there.
                  if (picked && !text.includes(picked)) {
                    setPicked(null)
                    street.onPlace(null, null)
                  }
                }}
                onPick={(s) => {
                  setPicked(s.line1)
                  street.onChange(s.text)
                  street.onPlace(s.lat, s.lng)
                }}
              />
            )}
          </Field>
          {showMap ? (
            <div className="flex flex-col gap-2">
              <PinMap
                lat={street.lat ?? area.lat}
                lng={street.lng ?? area.lng}
                zoom={street.lat != null ? 17 : 13}
                label={`Map of ${area.name}. Drag the pin to the front door.`}
                onMove={(lat, lng) => street.onPlace(lat, lng)}
              />
              <p className="text-base text-muted-foreground">
                {street.lat != null ? "Drag the pin to the front door if it is not quite right." : "Tap the map where the front door is."}
              </p>
            </div>
          ) : (
            map &&
            area && (
              <button
                type="button"
                onClick={() => setPlacing(true)}
                className="inline-flex min-h-11 items-center gap-2 self-start font-bold underline underline-offset-4"
              >
                <MapPin aria-hidden className="size-5" />
                Can&apos;t find the street? Put a pin on the map
              </button>
            )
          )}
        </>
      )}
    </div>
  )
}
