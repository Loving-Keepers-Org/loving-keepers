import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Check, X } from "lucide-react"
import { requireArea } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { serviceNames } from "@/lib/admin/data"
import { CHECK_LABEL, CHECKLIST_LABEL, STAGE_LABEL, STAGES, type Stage } from "@/lib/admin/pipeline"
import { AGE_BAND_LABEL, DOCUMENT_LABEL, ageOn, lagosToday } from "@/lib/validation/caregiver"
import { lagosDate, lagosDateTime } from "@/lib/dates"
import { AdminNav } from "@/components/admin/admin-nav"
import {
  CheckForm,
  DocumentReview,
  OpenFile,
  ReferenceCall,
  ServiceDecision,
  StageMover,
} from "@/components/admin/caregiver-controls"

export const metadata: Metadata = { title: "Applicant | Loving Keepers admin" }

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0]
const DOC_STATUS = { uploaded: "Waiting for review", verified: "Verified", rejected: "Rejected", expired: "Expired" } as const
const SERVICE_STATUS = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" } as const
const RESULT = { pending: "Waiting on result", passed: "Passed", failed: "Failed" } as const

const hhmm = (t: string) => t.slice(0, 5)

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 rounded-xl bg-card p-6" aria-labelledby={title.replace(/\W+/g, "-").toLowerCase()}>
      <h2 id={title.replace(/\W+/g, "-").toLowerCase()} className="text-xl">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="font-bold">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Done({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-start gap-2">
      {done ? (
        <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
      ) : (
        <X aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      )}
      <span>
        <span className="sr-only">{done ? "Done: " : "Not done: "}</span>
        {label}
      </span>
    </li>
  )
}

export default async function ApplicantPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const { data: cg } = await supabase
    .from("caregivers")
    .select("*, profiles(full_name, phone, email, phone_verified), service_areas(name)")
    .eq("id", id)
    .maybeSingle()
  if (!cg) notFound()

  const [docs, refs, checks, services, slots, events, consent, checklist, names] = await Promise.all([
    supabase.from("caregiver_documents").select("*").eq("caregiver_id", id).order("created_at"),
    supabase.from("caregiver_references").select("*").eq("caregiver_id", id).order("created_at"),
    supabase.from("caregiver_checks").select("*, profiles:checked_by(full_name)").eq("caregiver_id", id).order("created_at", { ascending: false }),
    supabase.from("caregiver_services").select("*").eq("caregiver_id", id).order("created_at"),
    supabase.from("availability").select("weekday, start_time, end_time").eq("caregiver_id", id).order("start_time"),
    supabase
      .from("caregiver_status_events")
      .select("*, profiles:actor_id(full_name)")
      .eq("caregiver_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("consents")
      .select("given_at, wording_version")
      .eq("profile_id", cg.profile_id)
      .eq("subject", "background_checks")
      .is("withdrawn_at", null)
      .order("given_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    cg.application_submitted_at
      ? supabase.rpc("caregiver_checklist", { p_caregiver_id: id })
      : Promise.resolve({ data: [] as { stage: Stage; item: string; done: boolean }[] }),
    serviceNames(),
  ])

  const name = cg.profiles?.full_name || "No name yet"
  const stage = cg.status as Stage
  const submitted = Boolean(cg.application_submitted_at)
  const stageInfo = STAGES.find((s) => s.key === stage)!
  const checkItems = (checklist.data ?? []).filter((i) => i.stage === "checks")
  const interviewItems = (checklist.data ?? []).filter((i) => i.stage === "interview")

  return (
    <>
      <AdminNav current="caregivers" />
      <p>
        <Link
          href={`/admin/caregivers?stage=${submitted ? stage : "draft"}`}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Back to {submitted ? STAGE_LABEL[stage] : "started applications"}
        </Link>
      </p>
      <h1 className="text-3xl">{name}</h1>
      <p className="mt-2 text-lg">
        <span className="rounded-md bg-mist px-2 py-1 font-bold">{submitted ? STAGE_LABEL[stage] : "Not sent yet"}</span>{" "}
        <span className="text-muted-foreground">{submitted ? stageInfo.description : `On step ${cg.application_step} of the form`}</span>
      </p>

      {submitted && (
        <Section title="Next step">
          {(stage === "checks" || stage === "interview") && (
            <div className="mb-6 grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="font-bold">Before the interview</h3>
                <ul className="mt-2 flex flex-col gap-1">
                  {checkItems.map((i) => (
                    <Done key={i.item} done={i.done} label={CHECKLIST_LABEL[i.item] ?? i.item} />
                  ))}
                </ul>
              </div>
              {stage === "interview" && (
                <div>
                  <h3 className="font-bold">Before approval</h3>
                  <ul className="mt-2 flex flex-col gap-1">
                    {interviewItems.map((i) => (
                      <Done key={i.item} done={i.done} label={CHECKLIST_LABEL[i.item] ?? i.item} />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <StageMover caregiverId={id} from={stage} />
        </Section>
      )}

      <Section title="About">
        <dl className="divide-y divide-border">
          <Row label="Phone">
            {cg.profiles?.phone ?? "Not given"}
            {cg.profiles?.phone && !cg.profiles.phone_verified && " (not verified)"}
          </Row>
          <Row label="Email">{cg.profiles?.email ?? "Not given"}</Row>
          <Row label="Photo">
            {cg.photo_path ? <OpenFile bucket="caregiver-photos" path={cg.photo_path} label="View photo" /> : "Not uploaded"}
          </Row>
          <Row label="Age">
            {cg.date_of_birth ? `${ageOn(cg.date_of_birth, lagosToday())} (born ${lagosDate(cg.date_of_birth)})` : "Not given"}
          </Row>
          <Row label="Experience">{cg.years_experience == null ? "Not given" : `${cg.years_experience} years`}</Row>
          <Row label="Languages">{cg.languages.join(", ") || "Not given"}</Row>
          <Row label="Cares for">
            {cg.age_groups.map((a) => AGE_BAND_LABEL[a]).join(", ") || "Not given"}
          </Row>
          <Row label="Area">
            {cg.service_areas?.name ?? "Not chosen"}, travels up to {cg.travel_radius_km} km
          </Row>
          <Row label="About them">
            <span className="whitespace-pre-line">{cg.bio || "Not written"}</span>
          </Row>
          <Row label="Check consent">
            {consent.data ? `Given ${lagosDateTime(consent.data.given_at)} (wording ${consent.data.wording_version})` : "Not given"}
          </Row>
          <Row label="Application">
            {cg.application_submitted_at ? `Sent ${lagosDateTime(cg.application_submitted_at)}` : "Not sent"}
          </Row>
          {cg.agreement_accepted_at && (
            <Row label="Agreement">
              Version {cg.agreement_version} accepted {lagosDateTime(cg.agreement_accepted_at)}
            </Row>
          )}
          <Row label="Payouts">
            {cg.paystack_subaccount_code || cg.paystack_recipient_code ? `${cg.bank_name} account ending ${cg.account_last4}` : "Not set up"}
          </Row>
        </dl>
      </Section>

      <Section title="Documents">
        {!docs.data?.length ? (
          <p className="text-muted-foreground">No documents uploaded.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {docs.data.map((d) => (
              <li key={d.id} className="flex flex-col gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-4">
                  <span className="font-bold">{DOCUMENT_LABEL[d.type]}</span>
                  <span className="text-muted-foreground">
                    {DOC_STATUS[d.status]} · uploaded {lagosDate(d.created_at)}
                    {d.expires_on && ` · expires ${lagosDate(d.expires_on)}`}
                  </span>
                  <OpenFile bucket="caregiver-documents" path={d.storage_path} label="Open document" />
                </div>
                <DocumentReview
                  caregiverId={id}
                  documentId={d.id}
                  status={d.status}
                  reviewNote={d.review_note}
                  expiresOn={d.expires_on}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="References">
        {!refs.data?.length ? (
          <p className="text-muted-foreground">No references given.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {refs.data.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
                <div>
                  <p className="font-bold">{r.name}</p>
                  <p>
                    {r.relationship} ·{" "}
                    <a href={`tel:${r.phone}`} className="underline underline-offset-4">
                      {r.phone}
                    </a>
                  </p>
                  <p className="text-muted-foreground">
                    {r.contacted_at ? `Called ${lagosDateTime(r.contacted_at)}` : "Not called yet"}
                  </p>
                </div>
                <ReferenceCall caregiverId={id} referenceId={r.id} called={Boolean(r.contacted_at)} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-muted-foreground">
          After calling, record a reference check below as passed or failed, with what they said in the notes. Caregivers cannot see checks.
        </p>
      </Section>

      <Section title="Checks">
        {checks.data?.length ? (
          <ul className="mb-6 flex flex-col gap-2">
            {checks.data.map((c) => (
              <li key={c.id} className="rounded-md bg-mist px-3 py-2">
                <span className="font-bold">
                  {CHECK_LABEL[c.check_type]}: {RESULT[c.result]}
                </span>
                <span className="block text-muted-foreground">
                  {c.checked_at ? lagosDateTime(c.checked_at) : lagosDateTime(c.created_at)}
                  {c.profiles?.full_name && ` by ${c.profiles.full_name}`}
                  {c.provider_ref && ` · ref ${c.provider_ref}`}
                </span>
                {c.notes && <span className="block whitespace-pre-line">{c.notes}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-6 text-muted-foreground">No checks recorded yet.</p>
        )}
        <h3 className="mb-3 font-bold">Record a check</h3>
        <CheckForm caregiverId={id} />
      </Section>

      <Section title="Services">
        <p className="mb-4 text-muted-foreground">
          Approve each service on its own. Offers only go to caregivers for services approved here.
        </p>
        {!services.data?.length ? (
          <p className="text-muted-foreground">No services chosen.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {services.data.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
                <p>
                  <span className="font-bold">{names[s.service_code] ?? s.service_code}</span>{" "}
                  <span className="text-muted-foreground">
                    {SERVICE_STATUS[s.status]}
                    {s.approved_at && s.status === "approved" && ` ${lagosDate(s.approved_at)}`}
                  </span>
                </p>
                <ServiceDecision caregiverId={id} serviceId={s.id} status={s.status} notes={s.notes} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Usual weekly hours">
        {!slots.data?.length ? (
          <p className="text-muted-foreground">No hours set.</p>
        ) : (
          <dl>
            {MONDAY_FIRST.filter((d) => slots.data.some((s) => s.weekday === d)).map((d) => (
              <Row key={d} label={DAYS[d]}>
                {slots.data
                  .filter((s) => s.weekday === d)
                  .map((s) => `${hhmm(s.start_time)} to ${hhmm(s.end_time)}`)
                  .join(", ")}
              </Row>
            ))}
          </dl>
        )}
      </Section>

      <Section title="History">
        {!events.data?.length ? (
          <p className="text-muted-foreground">No stage changes yet.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {events.data.map((e) => (
              <li key={e.id}>
                <span className="font-bold">
                  {STAGE_LABEL[e.from_status]} to {STAGE_LABEL[e.to_status]}
                </span>
                <span className="block text-muted-foreground">
                  {lagosDateTime(e.created_at)}
                  {e.profiles?.full_name && ` by ${e.profiles.full_name}`}
                </span>
                {e.note && <span className="block whitespace-pre-line">{e.note}</span>}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  )
}
