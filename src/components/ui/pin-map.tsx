"use client"

import * as React from "react"
import "leaflet/dist/leaflet.css"

const PIN = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="44" viewBox="0 0 36 44" aria-hidden="true"><path d="M18 43s15-13.6 15-25A15 15 0 0 0 3 18c0 11.4 15 25 15 25Z" fill="#2a7d7a" stroke="#fff" stroke-width="2.5"/><circle cx="18" cy="18" r="5.5" fill="#fff"/></svg>`

/**
 * A small map with a pin the person drags (or taps the map) to mark the front door. Tiles come through
 * /api/map-tile. Leaflet loads only in the browser, when the map is first shown.
 */
export function PinMap({
  lat,
  lng,
  zoom = 16,
  onMove,
  label,
}: {
  lat: number
  lng: number
  zoom?: number
  onMove: (lat: number, lng: number) => void
  label: string
}) {
  const box = React.useRef<HTMLDivElement>(null)
  const map = React.useRef<import("leaflet").Map | null>(null)
  const pin = React.useRef<import("leaflet").Marker | null>(null)
  const moved = React.useRef(onMove)
  moved.current = onMove

  React.useEffect(() => {
    let gone = false
    ;(async () => {
      const L = (await import("leaflet")).default
      if (gone || !box.current || map.current) return
      const m = L.map(box.current, { center: [lat, lng], zoom, minZoom: 5, maxZoom: 19, scrollWheelZoom: false, attributionControl: true })
      L.tileLayer("/api/map-tile/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: 'Powered by <a href="https://www.geoapify.com/">Geoapify</a> | © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m)
      const icon = L.divIcon({ html: PIN, className: "", iconSize: [36, 44], iconAnchor: [18, 43] })
      const p = L.marker([lat, lng], { draggable: true, icon, keyboard: true, title: label, alt: label }).addTo(m)
      p.on("dragend", () => {
        const at = p.getLatLng()
        moved.current(at.lat, at.lng)
      })
      m.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        p.setLatLng(e.latlng)
        moved.current(e.latlng.lat, e.latlng.lng)
      })
      map.current = m
      pin.current = p
    })()
    return () => {
      gone = true
      map.current?.remove()
      map.current = null
      pin.current = null
    }
    // The map is made once; later positions are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A new suggestion chosen: move the pin and the view there.
  React.useEffect(() => {
    const p = pin.current
    const m = map.current
    if (!p || !m) return
    const at = p.getLatLng()
    if (Math.abs(at.lat - lat) > 1e-7 || Math.abs(at.lng - lng) > 1e-7) {
      p.setLatLng([lat, lng])
      m.setView([lat, lng], Math.max(m.getZoom(), zoom))
    }
  }, [lat, lng, zoom])

  return <div ref={box} role="application" aria-label={label} className="relative z-0 h-52 w-full overflow-hidden rounded-2xl bg-mist sm:h-60" />
}
