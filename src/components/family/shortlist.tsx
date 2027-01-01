"use client"

import { useState, useTransition } from "react"
import { PersonAvatar } from "@/components/brand/person-avatar"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { chooseCaregiver } from "@/app/account/actions"

export type ShortlistProfile = {
  id: string
  firstName: string
  photoUrl: string | null
  services: string[]
  yearsExperience: number | null
  languages: string[]
  bio: string
  rating: number | null
  reviewCount: number
  chosen: boolean
}

function experience(years: number | null) {
  if (!years) return "Less than a year of caregiving experience"
  return years === 1 ? "1 year of caregiving experience" : `${years} years of caregiving experience`
}

/** The caregivers on the request's shortlist (found automatically, or sent by an admin). The family picks one. */
export function Shortlist({ profiles, open }: { profiles: ShortlistProfile[]; open: boolean }) {
  const [asking, setAsking] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <ul className="flex flex-col gap-4">
        {profiles.map((p) => (
          <li key={p.id} className="rounded-xl bg-surface p-5 ring-1 ring-line sm:p-6">
            <div className="flex items-start gap-4">
              <PersonAvatar name={p.firstName} photoUrl={p.photoUrl} size={72} />
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="text-xl">
                  {p.firstName}
                  {p.chosen && <span className="font-normal text-muted-foreground">, your choice</span>}
                </h3>
                <p className="text-base text-muted-foreground">
                  {p.rating !== null
                    ? `Rated ${p.rating} out of 5 from ${p.reviewCount} ${p.reviewCount === 1 ? "review" : "reviews"}`
                    : "New to Loving Keepers, no ratings yet"}
                </p>
              </div>
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              <dt className="font-bold">Experience</dt>
              <dd>{experience(p.yearsExperience)}</dd>
              <dt className="font-bold">Approved for</dt>
              <dd>{p.services.join("; ")}</dd>
              {p.languages.length > 0 && (
                <>
                  <dt className="font-bold">Speaks</dt>
                  <dd>{p.languages.join(", ")}</dd>
                </>
              )}
            </dl>
            {p.bio && <p className="mt-4 whitespace-pre-line">{p.bio}</p>}
            {open &&
              (asking === p.id ? (
                <div className="mt-5 flex flex-col gap-3" role="group" aria-labelledby={`choose-${p.id}`}>
                  <p id={`choose-${p.id}`} className="font-bold">
                    Choose {p.firstName}? The others will not be booked.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      loading={pending}
                      onClick={() =>
                        start(async () => {
                          setError(null)
                          const res = await chooseCaregiver(p.id)
                          if (!res.ok) setError(res.message ?? "That did not work. Try again.")
                          setAsking(null)
                        })
                      }
                    >
                      Yes, choose {p.firstName}
                    </Button>
                    <Button type="button" variant="ghost" disabled={pending} onClick={() => setAsking(null)}>
                      Not yet
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="outline" className="mt-5" onClick={() => setAsking(p.id)}>
                  Choose {p.firstName}
                </Button>
              ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
