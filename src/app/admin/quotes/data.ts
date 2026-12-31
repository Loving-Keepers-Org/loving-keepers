import "server-only"
import { createClient } from "@/lib/supabase/server"

/** What the quote form needs: the services on offer and the local booking fee. */
export async function quoteFormData() {
  const supabase = await createClient()
  const [services, fee] = await Promise.all([
    supabase.from("services").select("code, name, components").eq("active", true).order("sort_order"),
    supabase.from("settings").select("value").eq("key", "family_fee_bps").maybeSingle(),
  ])
  const local = Number((fee.data?.value as { local?: unknown } | null)?.local)
  return { services: services.data ?? [], familyFeeBps: Number.isFinite(local) ? local : 0 }
}
