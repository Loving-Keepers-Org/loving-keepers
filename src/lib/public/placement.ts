import "server-only"
import { createPublicClient } from "@/lib/supabase/public"
import { readPlacementFees, type PlacementFees } from "@/lib/placement-fee"

/** The placement fees and guarantee from the public settings (the defaults if they cannot be read). */
export async function getPlacementTerms(): Promise<{ fees: PlacementFees; guaranteeDays: number }> {
  const supabase = createPublicClient()
  const { data } = supabase ? await supabase.from("settings").select("key, value").in("key", ["placement_fees_kobo", "placement_guarantee_days"]) : { data: null }
  const days = Number(data?.find((r) => r.key === "placement_guarantee_days")?.value)
  return { fees: readPlacementFees(data?.find((r) => r.key === "placement_fees_kobo")?.value), guaranteeDays: Number.isInteger(days) && days >= 0 ? days : 60 }
}
