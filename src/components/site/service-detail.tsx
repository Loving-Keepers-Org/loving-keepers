import { X } from "lucide-react"
import { CheckList } from "@/components/site/blocks"
import { SERVICE_DETAIL } from "@/content/services"

/** What a service includes and leaves out, with its note. */
export function ServiceDetailBody({ code, description, tone = "light" }: { code: string; description: string; tone?: "light" | "dark" }) {
  const detail = SERVICE_DETAIL[code]
  if (!detail) return <p>{description}</p>
  const muted = tone === "dark" ? "text-white/80" : "text-muted-foreground"
  return (
    <div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="font-bold">Possible support includes</h3>
          <CheckList className="mt-3" tone={tone === "dark" ? "inherit" : "accent"} items={detail.includes} />
        </div>
        <div>
          <h3 className="font-bold">Not included</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {detail.notIncluded.map((n) => (
              <li key={n} className={`flex gap-3 ${muted}`}>
                <X aria-hidden className="mt-1 size-5 shrink-0" />
                {n}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {detail.note && <p className={`mt-6 ${muted}`}>{detail.note}</p>}
    </div>
  )
}
