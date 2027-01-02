import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { breadcrumbData, JsonLd } from "@/lib/seo/json-ld"

export type Crumb = { name: string; path: string }

/** Visible breadcrumbs plus the matching structured data. Home is added first. */
export function Breadcrumbs({ items, className = "" }: { items: Crumb[]; className?: string }) {
  const all = [{ name: "Home", path: "/" }, ...items]
  return (
    <>
      <JsonLd data={breadcrumbData(all)} />
      <nav aria-label="Breadcrumb" className={className}>
        <ol className="flex flex-wrap items-center gap-1 text-base text-muted-foreground">
          {all.map((c, i) => (
            <li key={c.path} className="flex items-center gap-1">
              {i > 0 && <ChevronRight aria-hidden className="size-4" />}
              {i === all.length - 1 ? (
                <span aria-current="page" className="font-bold text-foreground">
                  {c.name}
                </span>
              ) : (
                <Link href={c.path} className="underline-offset-4 hover:text-foreground hover:underline">
                  {c.name}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  )
}
