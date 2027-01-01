import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight, HeartHandshake, UserPlus, Users } from "lucide-react"
import { Card, Pill } from "@/components/family/page-ui"
import { Empty } from "@/components/family/care-list"
import { SharedCircles } from "@/components/family/care-circle"
import { buttonVariants } from "@/components/ui/button"
import { Band, Lift } from "@/components/portal/band"
import { getRecipients } from "@/lib/family/data"
import { getCare } from "@/lib/family/care"
import { AGE_BAND_LABEL } from "@/lib/validation/family"

export const metadata: Metadata = { title: "People you care for | Loving Keepers" }

export default async function PeoplePage() {
  const [recipients, { shared }] = await Promise.all([getRecipients(), getCare()])

  return (
    <>
      <Band title="People">
        <p className="mt-1 max-w-xl text-white/75">Everyone you book care for: you, or the people you look after.</p>
        <Link href="/account/people/new" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-bold text-sidebar hover:bg-mist">
          <UserPlus aria-hidden className="size-5" />
          Add someone
        </Link>
      </Band>
      <Lift>
        {recipients.length === 0 ? (
          <div>
            <Empty
              icon={Users}
              title="Nobody added yet"
              action={
                <Link href="/account/people/new" className={buttonVariants()}>
                  Add someone
                </Link>
              }
            >
              Add the person who needs care, with an emergency contact and their consent. It takes a few minutes, and you only do it once.
            </Empty>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            {recipients.map((r) => (
              <li key={r.id}>
                <Link href={`/account/people/${r.id}`} className="group flex h-full items-start gap-4 rounded-2xl bg-surface p-5 shadow-[0_12px_30px_rgb(15_58_61/0.12)] ring-1 ring-line/60 hover:ring-accent">
                  <span aria-hidden className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-tint-lilac text-lg font-bold">
                    {r.name
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((x) => x[0]?.toUpperCase())
                      .join("")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-bold group-hover:text-accent">{r.name}</span>
                    <span className="block text-base text-muted-foreground">
                      {AGE_BAND_LABEL[r.age_band]}
                      {r.service_areas?.name ? ` · ${r.service_areas.name}` : ""}
                    </span>
                    <span className="mt-3 flex flex-wrap gap-1.5">
                      <Pill tone={r.consent_recorded_at ? "ok" : "warn"}>{r.consent_recorded_at ? "Consent recorded" : "Consent needed"}</Pill>
                      <Pill tone={r.support_passports ? "ok" : "quiet"}>{r.support_passports ? "Support passport" : "No support passport"}</Pill>
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="mt-3 size-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {shared.length > 0 && (
          <Card title="Shared with you" icon={HeartHandshake}>
            <p className="-mt-2 mb-4 text-muted-foreground">People whose care circle you are part of. What you can do depends on what their family allows.</p>
            <SharedCircles
              circles={shared.map((c) => ({
                id: c.id,
                recipientName: c.recipient_name,
                familyName: c.family_name,
                canManage: c.can_manage_bookings,
                accepted: Boolean(c.accepted_at),
              }))}
            />
          </Card>
        )}
      </Lift>
    </>
  )
}
