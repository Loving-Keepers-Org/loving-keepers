// An LGA as the location dropdowns see it. Shared by server loaders and client forms.
export type AreaOption = { id: string; name: string; state: string; open: boolean; lat: number; lng: number }

/** "Ikeja, Lagos" */
export function areaLabel(a: Pick<AreaOption, "name" | "state"> | null | undefined): string {
  if (!a) return ""
  return a.state ? `${a.name}, ${a.state}` : a.name
}

/** The states that have LGAs in the list, in order. */
export function statesOf(areas: AreaOption[]): string[] {
  return [...new Set(areas.map((a) => a.state))].filter(Boolean).sort((x, y) => x.localeCompare(y))
}
