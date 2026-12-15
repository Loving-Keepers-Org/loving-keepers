import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Panel } from "@/components/caregiver/wizard-shell"
import { PassportForm } from "@/components/family/passport-form"
import { getFamily } from "@/lib/family/data"
import { lagosDate } from "@/lib/dates"

export const metadata: Metadata = { title: "Special Needs Support Passport | Loving Keepers" }

export default async function PassportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, profile } = await getFamily()
  const { data: r } = await supabase
    .from("care_recipients")
    .select("id, name, support_passports(*)")
    .eq("id", id)
    .eq("family_profile_id", profile.id)
    .is("archived_at", null)
    .maybeSingle()
  if (!r) notFound()
  const p = r.support_passports
  const first = r.name.split(" ")[0]

  return (
    <>
      <Link href={`/family/people/${r.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to {first}
      </Link>
      <h1 className="mt-2 text-3xl">{first}&apos;s Support Passport</h1>
      <p className="mt-3 text-muted-foreground">
        Write it the way you would explain {first} to someone new. Each save gets a new version number, and their caregiver
        sees the latest one once a booking is confirmed.
        {p ? ` This is version ${p.version}, saved ${lagosDate(p.updated_at)}.` : ""}
      </p>
      <div className="mt-8">
        <Panel>
          <PassportForm
            recipientId={r.id}
            defaults={{
              communication: p?.communication ?? "",
              routines: p?.routines ?? "",
              sensory: p?.sensory ?? "",
              triggers: p?.triggers ?? "",
              mobility: p?.mobility ?? "",
              appointments: p?.appointments ?? "",
              do_not_do: p?.do_not_do ?? "",
            }}
          />
        </Panel>
      </div>
    </>
  )
}
