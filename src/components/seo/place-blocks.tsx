import Image from "next/image"
import Link from "next/link"
import { MapPin } from "lucide-react"
import { SERVICE_DETAIL, SERVICE_SLUG, serviceHref } from "@/content/services"
import { BOOKING_STEPS } from "@/content/seo"
import { fromLine } from "@/lib/public/from-price"
import type { PublicRates } from "@/lib/public/rates"
import { lgaPath, type OpenLga } from "@/lib/seo/areas"
import { servicePhoto } from "@/lib/site/service-photos"

/** Chips linking to each open LGA's page. */
export function LgaChips({ lgas, current }: { lgas: OpenLga[]; current?: string }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {lgas.map((l) => (
        <li key={l.id}>
          <Link
            href={lgaPath(l)}
            aria-current={l.id === current ? "page" : undefined}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 ring-1 ring-line hover:ring-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:ring-primary"
          >
            <MapPin aria-hidden className="size-4" />
            {l.name}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** A card per service, linking to its page for a place (or the general page) with the "from" price. */
export function ServiceCards({ rates, hrefFor }: { rates: PublicRates; hrefFor?: (code: string, slug: string) => string }) {
  const services = rates.services.filter((s) => SERVICE_SLUG[s.code])
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {services.map((s) => {
        const price = fromLine(rates, s.code)
        return (
          <li key={s.code}>
            <Link href={hrefFor ? hrefFor(s.code, SERVICE_SLUG[s.code]) : serviceHref(s.code)} className="group flex h-full flex-col overflow-hidden rounded-xl bg-surface ring-1 ring-line hover:ring-foreground">
              <Image src={servicePhoto(s.code)} alt="" placeholder="blur" sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" className="aspect-[16/9] w-full object-cover" />
              <span className="flex flex-1 flex-col gap-2 p-5">
                <span className="text-lg font-bold group-hover:underline">{s.name}</span>
                <span className="text-muted-foreground">{SERVICE_DETAIL[s.code]?.summary ?? s.description}</span>
                {price && <span className="mt-auto pt-2 font-bold">{price}</span>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function BookingSteps() {
  return (
    <ol className="grid gap-6 md:grid-cols-3">
      {BOOKING_STEPS.map((s, i) => (
        <li key={s.title} className="rounded-xl bg-surface p-6 ring-1 ring-line">
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span>
          <h3 className="mt-4 text-xl">{s.title}</h3>
          <p className="mt-2 text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  )
}

/** The structured data for a place we serve. */
export function placeData(name: string, containedIn?: string) {
  return {
    "@type": "AdministrativeArea",
    name,
    containedInPlace: containedIn ? { "@type": "State", name: containedIn, containedInPlace: { "@type": "Country", name: "Nigeria" } } : { "@type": "Country", name: "Nigeria" },
  }
}
