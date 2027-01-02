import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, MapPin } from "lucide-react"
import { cn } from "cn"
import { requireArea } from "@/lib/auth/session"
import { serviceNames } from "@/lib/admin/data"
import { CHECK_LABEL, STAGE_LABEL, type Stage } from "@/lib/admin/pipeline"
import { CHECK_ITEMS, filterFor, loadApplicant, loadQueue, queueCounts } from "@/lib/admin/review"
import { AGE_BAND_LABEL, DOCUMENT_LABEL, ageOn, lagosToday } from "@/lib/validation/caregiver"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { OpenFile } from "@/components/admin/caregiver-controls"
import { ReviewQueue } from "@/components/admin/review/queue"
import { ReviewPanel, type CheckItem, type DocItem, type ReviewData } from "@/components/admin/review/review-panel"
import { evaluate, sheetSchema } from "@/lib/admin/assessment"

export const metadata: Metadata = { title: "Applicant | Loving Keepers admin" }

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0]
const RESULT = { pending: "Started, waiting on result", passed: "Passed", failed: "Failed" } as const
const REQUIRED_DOCS = [
  { type: "id", item: "id_document_verified" },
  { type: "caregiver_certificate", item: "caregiver_certificate_verified" },
  { type: "bls_certificate", item: "bls_certificate_verified" },
] as const
const CHECKS: { type: CheckItem["type"]; item: string; label: string }[] = [
  { type: "id", item: "id_check", label: "ID check" },
  { type: "address", item: "address_check", label: "Address check" },
  { type: "reference", item: "reference_check", label: "References" },
  { type: "interview", item: "interview", label: "Interview" },
  { type: "practical", item: "practical", label: "Practical assessment" },
]
const TABS = [
  { key: "checklist", label: "Checklist" },
  { key: "application", label: "Application" },
  { key: "history", label: "History" },
] as const
type Tab = (typeof TABS)[number]["key"]

const hhmm = (t: string) => t.slice(0, 5)
const parseSheet = (scores: unknown) => {
  const r = sheetSchema.safeParse(scores)
  return r.success ? r.data : null
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[11rem_1fr]">
      <dt className="font-bold">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export default async function ApplicantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const rawTab = (await searchParams).tab
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "checklist"

  const a = await loadApplicant(id)
  if (!a) notFound()
  const { cg } = a
  const stage = cg.status as Stage
  const submitted = Boolean(cg.application_submitted_at)
  const filter = filterFor(stage, submitted)
  const [rows, counts, names] = await Promise.all([loadQueue(filter), queueCounts(), serviceNames()])

  const done = new Map(a.checklist.map((c) => [c.item, c.done]))
  const doneCount = CHECK_ITEMS.filter((i) => done.get(i)).length
  const at = rows.findIndex((r) => r.id === id)
  const nextRow = at >= 0 ? rows[at + 1] : rows.find((r) => r.id !== id)

  const latestDoc = (type: string) => a.docs.find((d) => d.type === type) ?? null
  const docItem = (type: string, required: boolean, item?: string): DocItem => {
    const d = latestDoc(type)
    return {
      key: type,
      label: DOCUMENT_LABEL[type as keyof typeof DOCUMENT_LABEL] ?? "Document",
      required,
      done: item ? Boolean(done.get(item)) : d?.status === "verified",
      doc: d && { id: d.id, path: d.storage_path, status: d.status, note: d.review_note, expiresOn: d.expires_on && lagosDate(d.expires_on), uploaded: lagosDate(d.created_at) },
    }
  }
  // The latest practical sheet, if it was recorded as a pass, may rule some services out.
  const atRiskServices = () => {
    const latest = a.checks.find((c) => c.check_type === "practical")
    const sheet = latest?.result === "passed" ? parseSheet(latest.scores) : null
    if (!sheet) return []
    const codes = evaluate(sheet).servicesAtRisk
    return a.services.filter((s) => codes.includes(s.service_code)).map((s) => s.id)
  }
  const optionalTypes = [...new Set(a.docs.map((d) => d.type).filter((t) => !REQUIRED_DOCS.some((r) => r.type === t)))]
  const data: ReviewData = {
    caregiverId: id,
    stage,
    submitted,
    docs: [...REQUIRED_DOCS.map((r) => docItem(r.type, true, r.item)), ...optionalTypes.map((t) => docItem(t, false))],
    checks: CHECKS.map((c) => {
      const l = a.checks.find((x) => x.check_type === c.type)
      return {
        type: c.type,
        label: c.label,
        done: Boolean(done.get(c.item)),
        latest: l ? { result: l.result, notes: l.notes, when: lagosDate(l.checked_at ?? l.created_at), by: l.profiles?.full_name ?? null, sheet: parseSheet(l.scores) } : null,
      }
    }),
    refs: a.refs.map((r) => ({ id: r.id, name: r.name, relationship: r.relationship, phone: r.phone, called: r.contacted_at })),
    services: a.services.map((s) => ({ id: s.id, code: s.service_code, name: names[s.service_code] ?? s.service_code, status: s.status })),
    interview: a.interview && {
      id: a.interview.id,
      startsAt: a.interview.starts_at,
      label: lagosDateTime(a.interview.starts_at),
      local: new Date(new Date(a.interview.starts_at).getTime() + 3_600_000).toISOString().slice(0, 16),
      mode: a.interview.mode === "video" ? "video" : "in_person",
      place: a.interview.place,
      details: a.interview.details,
      past: new Date(a.interview.starts_at).getTime() < Date.now(),
    },
    atRisk: atRiskServices(),
    next: nextRow && nextRow.id !== id ? { id: nextRow.id, name: nextRow.name } : null,
  }
  const name = cg.profiles?.full_name || "No name yet"

  return (
    <>
      <h1 className="sr-only">Caregivers</h1>
      <div className="grid overflow-hidden rounded-xl bg-card ring-1 ring-line lg:h-[calc(100vh-6rem)] lg:grid-cols-[320px_1fr]">
        <div className="hidden min-h-0 border-r border-line lg:block">
          <ReviewQueue filter={filter} rows={rows} counts={counts} currentId={id} />
        </div>

        <div className="min-h-0 overflow-y-auto">
          <div className="px-5 pt-5 sm:px-6">
            <Link href={`/admin/caregivers?show=${filter}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-bold lg:hidden">
              <ChevronLeft aria-hidden className="size-5" /> All applicants
            </Link>
            <div className="flex flex-wrap items-start gap-4">
              {cg.photo_path && (
                <OpenFile
                  bucket="caregiver-photos"
                  path={cg.photo_path}
                  title={`Photo of ${name}`}
                  className="inline-flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-lg font-bold text-primary ring-2 ring-primary/20 hover:ring-primary focus-visible:outline-3 focus-visible:outline-ring"
                  // eslint-disable-next-line @next/next/no-img-element
                  label={a.photoUrl ? <img src={a.photoUrl} alt="View photo" className="size-full object-cover" /> : <span aria-label="View photo">{name.slice(0, 1)}</span>}
                />
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-3xl">{name}</h2>
                <p className="text-muted-foreground">
                  <MapPin aria-hidden className="mr-1 inline size-4" />
                  {cg.service_areas?.name ?? "No area"} · {submitted ? `Applied ${lagosDate(cg.application_submitted_at!)}` : `Not sent · on step ${cg.application_step}`}
                  {cg.profiles?.phone && (
                    <>
                      {" · "}
                      <a href={`tel:${cg.profiles.phone}`} className="underline underline-offset-4">{cg.profiles.phone}</a>
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className={cn("rounded-full px-3 py-1 text-sm font-bold", stage === "approved" ? "bg-primary/10 text-primary" : stage === "rejected" ? "bg-destructive/10 text-destructive" : stage === "suspended" ? "bg-amber-100 text-amber-900" : "bg-mist")}>
                  {submitted ? (filter === "waiting" ? "Waiting for review" : STAGE_LABEL[stage]) : "Not sent"}
                </span>
                {submitted && (
                  <span className="flex items-center gap-2 text-base font-bold tabular-nums">
                    <span className="h-2 w-24 overflow-hidden rounded-full bg-mist"><span className="block h-full rounded-full bg-primary" style={{ width: `${(doneCount / CHECK_ITEMS.length) * 100}%` }} /></span>
                    {doneCount} of {CHECK_ITEMS.length} done
                  </span>
                )}
              </div>
            </div>

            <nav aria-label="Applicant" className="mt-4 flex gap-1 border-b border-line">
              {TABS.map((t) => (
                <Link
                  key={t.key}
                  href={`/admin/caregivers/${id}${t.key === "checklist" ? "" : `?tab=${t.key}`}`}
                  aria-current={t.key === tab ? "page" : undefined}
                  className={cn("-mb-px inline-flex min-h-11 items-center border-b-2 px-4 font-bold", t.key === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
                >
                  {t.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="px-5 pt-4 sm:px-6">
            {tab === "checklist" && <ReviewPanel key={id} data={data} />}

            {tab === "application" && (
              <div className="pb-8">
                <dl className="divide-y divide-border">
                  <Row label="Email">{cg.profiles?.email ?? "Not given"}</Row>
                  <Row label="Phone">
                    {cg.profiles?.phone ?? "Not given"}
                    {cg.profiles?.phone && !cg.profiles.phone_verified && " (not verified)"}
                  </Row>
                  <Row label="Photo">{cg.photo_path ? <OpenFile bucket="caregiver-photos" path={cg.photo_path} title={`Photo of ${name}`} label="View photo" /> : "Not uploaded"}</Row>
                  <Row label="Age">{cg.date_of_birth ? `${ageOn(cg.date_of_birth, lagosToday())} (born ${lagosDate(cg.date_of_birth)})` : "Not given"}</Row>
                  <Row label="Experience">{cg.years_experience == null ? "Not given" : `${cg.years_experience} years`}</Row>
                  <Row label="Languages">{cg.languages.join(", ") || "Not given"}</Row>
                  <Row label="Cares for">{cg.age_groups.map((g) => AGE_BAND_LABEL[g]).join(", ") || "Not given"}</Row>
                  <Row label="Area">{cg.service_areas?.name ?? "Not chosen"}, travels up to {cg.travel_radius_km} km</Row>
                  <Row label="Services">{a.services.map((s) => names[s.service_code] ?? s.service_code).join(", ") || "None chosen"}</Row>
                  <Row label="About them"><span className="whitespace-pre-line">{cg.bio || "Not written"}</span></Row>
                  <Row label="Usual hours">
                    {!a.slots.length
                      ? "No hours set"
                      : MONDAY_FIRST.filter((d) => a.slots.some((s) => s.weekday === d)).map((d) => (
                          <span key={d} className="block">
                            <span className="inline-block w-28">{DAYS[d]}</span>
                            {a.slots.filter((s) => s.weekday === d).map((s) => `${hhmm(s.start_time)}–${hhmm(s.end_time)}`).join(", ")}
                          </span>
                        ))}
                  </Row>
                  <Row label="Check consent">{a.consent ? `Given ${lagosDateTime(a.consent.given_at)} (wording ${a.consent.wording_version})` : "Not given"}</Row>
                  {cg.agreement_accepted_at && <Row label="Agreement">Version {cg.agreement_version} accepted {lagosDateTime(cg.agreement_accepted_at)}</Row>}
                  <Row label="Payouts">{cg.paystack_subaccount_code || cg.paystack_recipient_code ? `${cg.bank_name} account ending ${cg.account_last4}` : "Not set up"}</Row>
                </dl>
              </div>
            )}

            {tab === "history" && (
              <div className="grid gap-8 pb-8 md:grid-cols-2">
                <section>
                  <h3 className="text-lg">Decisions</h3>
                  {!a.events.length ? (
                    <p className="mt-2 text-muted-foreground">No stage changes yet.</p>
                  ) : (
                    <ol className="mt-2 flex flex-col gap-3">
                      {a.events.map((e) => (
                        <li key={e.id} className="rounded-lg bg-mist/60 px-3 py-2">
                          <span className="font-bold">{STAGE_LABEL[e.from_status]} → {STAGE_LABEL[e.to_status]}</span>
                          <span className="block text-base text-muted-foreground">{lagosDateTime(e.created_at)}{e.profiles?.full_name && ` by ${e.profiles.full_name}`}</span>
                          {e.note && <span className="block whitespace-pre-line">{e.note}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
                <section>
                  <h3 className="text-lg">Checks recorded</h3>
                  {!a.checks.length ? (
                    <p className="mt-2 text-muted-foreground">No checks recorded yet.</p>
                  ) : (
                    <ol className="mt-2 flex flex-col gap-3">
                      {a.checks.map((c) => (
                        <li key={c.id} className="rounded-lg bg-mist/60 px-3 py-2">
                          <span className="font-bold">{CHECK_LABEL[c.check_type]}: {c.notes === "Reopened" ? "Reopened" : RESULT[c.result]}</span>
                          <span className="block text-base text-muted-foreground">
                            {lagosDateTime(c.checked_at ?? c.created_at)}
                            {c.profiles?.full_name && ` by ${c.profiles.full_name}`}
                            {c.provider_ref && ` · ref ${c.provider_ref}`}
                          </span>
                          {c.notes && c.notes !== "Reopened" && <span className="block whitespace-pre-line">{c.notes}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                  <h3 className="mt-6 text-lg">All uploads</h3>
                  <ul className="mt-2 flex flex-col gap-2">
                    {a.docs.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-mist/60 px-3 py-1">
                        <span>
                          <span className="font-bold">{DOCUMENT_LABEL[d.type]}</span>
                          <span className="text-base text-muted-foreground"> · {d.status} · {lagosDate(d.created_at)}</span>
                        </span>
                        <OpenFile bucket="caregiver-documents" path={d.storage_path} title={DOCUMENT_LABEL[d.type]} label="View" />
                      </li>
                    ))}
                    {!a.docs.length && <li className="text-muted-foreground">Nothing uploaded.</li>}
                  </ul>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
