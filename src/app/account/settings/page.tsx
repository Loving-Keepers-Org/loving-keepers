import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight, FileText, LifeBuoy, LogOut, ShieldCheck, UserRound } from "lucide-react"
import { Card } from "@/components/family/page-ui"
import { Band, Lift } from "@/components/portal/band"
import { EmailRow, NameRow, PasswordRow, PhoneRow } from "@/components/account/settings-forms"
import { getFamily } from "@/lib/family/data"
import { signOut } from "@/app/(auth)/actions"

export const metadata: Metadata = { title: "Account settings | Loving Keepers" }

export default async function SettingsPage() {
  const { profile } = await getFamily()
  const initials = profile.full_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")

  return (
    <>
      <Band title="Account">
        <div className="mt-4 flex items-center gap-4">
          <span aria-hidden className="inline-flex size-16 shrink-0 items-center justify-center rounded-full bg-white/15 text-2xl font-bold">
            {initials || "?"}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xl font-bold">{profile.full_name}</p>
            <p className="truncate text-white/75">{profile.email}</p>
            <p className="mt-1 text-sm font-bold tracking-wide text-white/60 uppercase">Customer account</p>
          </div>
        </div>
      </Band>
      <Lift>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card title="Your details" icon={UserRound}>
              <div className="flex flex-col divide-y divide-line">
                <NameRow name={profile.full_name} />
                <EmailRow email={profile.email ?? ""} />
                <PhoneRow phone={profile.phone} verified={profile.phone_verified} />
              </div>
            </Card>
            <Card title="Sign-in and security" icon={ShieldCheck}>
              <div className="flex flex-col divide-y divide-line">
                <PasswordRow />
              </div>
            </Card>
          </div>

          <aside className="flex min-w-0 flex-col gap-6">
            <Card title="Help" icon={LifeBuoy}>
              <ul className="-my-1 flex flex-col">
                {[
                  { href: "/faq", label: "Questions and answers" },
                  { href: "/contact", label: "Contact us" },
                  { href: "/safety", label: "How we keep care safe" },
                ].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex min-h-12 items-center justify-between gap-3 hover:text-accent">
                      <span className="font-bold">{l.label}</span>
                      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Legal" icon={FileText}>
              <ul className="-my-1 flex flex-col">
                {[
                  { href: "/terms", label: "Terms" },
                  { href: "/privacy", label: "Privacy" },
                  { href: "/cookies", label: "Cookies" },
                ].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex min-h-12 items-center justify-between gap-3 hover:text-accent">
                      <span className="font-bold">{l.label}</span>
                      <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <form action={signOut}>
              <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-surface font-bold text-destructive ring-1 ring-line hover:bg-mist">
                <LogOut aria-hidden className="size-5" />
                Log out
              </button>
            </form>
          </aside>
        </div>
      </Lift>
    </>
  )
}
