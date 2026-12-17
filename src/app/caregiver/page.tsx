import type { Metadata } from "next"
import Link from "next/link"
import { Check } from "lucide-react"
import { Panel } from "@/components/caregiver/wizard-shell"
import { FormMessage } from "@/components/ui/field"
import { getMissing, getMyCaregiver } from "@/lib/caregiver/data"
import { STEPS, stepHref, stepIsDone } from "@/lib/caregiver/steps"
import { diditConfigured, MAX_ID_CHECK_ATTEMPTS } from "@/lib/didit/client"
import { IdCheckButton } from "@/components/caregiver/id-check"

export const metadata: Metadata = { title: "Your caregiver dashboard | Loving Keepers" }

const STATUS_TEXT: Record<string, string> = {
  applied: "A coordinator will review your application and contact you.",
  checks: "A coordinator is checking your ID, address and references.",
  interview: "A coordinator will contact you to arrange your interview and practical assessment.",
  suspended: "Your account is on hold while a coordinator reviews it. They will contact you.",
  rejected: "Your application was not successful this time. Contact us if you have questions.",
}

const SERVICE_STATUS = { pending: "Waiting for review", approved: "Approved", rejected: "Not approved" } as const

const primaryLink =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 font-bold text-primary-foreground hover:bg-accent-hover"
const textLink = "inline-flex min-h-11 items-center underline underline-offset-4"

const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("en-NG", { dateStyle: "long", timeZone: "Africa/Lagos" }).format(new Date(d))

/** The online NIN check, while the application is with the coordinators. Null when there is nothing to show. */
async function IdCheckPanel({ returned }: { returned: boolean }) {
  const { caregiver, supabase } = await getMyCaregiver()
  if (!diditConfigured() || !["applied", "checks"].includes(caregiver.status)) return null
  const { data } = await supabase
    .from("id_verifications")
    .select("status")
    .eq("caregiver_id", caregiver.id)
    .order("created_at", { ascending: false })
  const sessions = data ?? []
  const latest = sessions[0]?.status
  const privacy = (
    <p className="mt-3 text-muted-foreground">
      You enter your NIN on the page of Didit, our verification provider, who checks it with NIMC. We are told only whether it
      matched. We do not keep your NIN.
    </p>
  )

  if (sessions.some((s) => s.status === "Approved")) {
    return (
      <Panel title="Your NIN check">
        <p>Your NIN has been checked. Thank you.</p>
      </Panel>
    )
  }
  if (latest === "In Review") {
    return (
      <Panel title="Your NIN check">
        <p>Your NIN check is being reviewed. A coordinator will contact you if they need anything.</p>
      </Panel>
    )
  }
  if (latest === "Declined" && sessions.length >= MAX_ID_CHECK_ATTEMPTS) {
    return (
      <Panel title="Your NIN check">
        <p>The online check did not work for you. A coordinator will contact you to check your ID another way.</p>
      </Panel>
    )
  }
  if (returned && latest && latest !== "Declined") {
    return (
      <Panel title="Your NIN check">
        <p>Thank you. We are waiting for the result, which usually takes a few minutes. Refresh this page to see it.</p>
        {latest === "Not Started" || latest === "In Progress" ? (
          <div className="mt-4">
            <IdCheckButton label="I did not finish: carry on" />
          </div>
        ) : null}
      </Panel>
    )
  }
  return (
    <Panel title="Check your NIN">
      {latest === "Declined" ? (
        <p>
          Your NIN did not match the NIMC record. Check you typed it correctly, and that your name and date of birth are
          written the same way as on your NIN slip, then try again.
        </p>
      ) : (
        <p>Help us check your identity faster: confirm your National Identification Number (NIN). It takes about 2 minutes.</p>
      )}
      {privacy}
      <div className="mt-5">
        <IdCheckButton label={latest === "Declined" ? "Try again" : latest ? "Carry on with my NIN check" : "Check my NIN"} />
      </div>
    </Panel>
  )
}

export default async function CaregiverHome({ searchParams }: { searchParams: Promise<{ sent?: string; id_check?: string }> }) {
  const { session, caregiver, supabase } = await getMyCaregiver()
  const { sent, id_check } = await searchParams
  const firstName = session.profile.full_name.split(" ")[0]

  // Not sent yet: show progress and where to carry on.
  if (!caregiver.application_submitted_at) {
    const missing = await getMissing()
    const steps = STEPS.filter((s) => s.slug !== "review")
    const started = caregiver.application_step > 1
    return (
      <>
        <h1 className="text-3xl">{started ? `Welcome back, ${firstName}` : `Welcome, ${firstName}`}</h1>
        <p className="mt-3 text-muted-foreground">
          Finish your application so a coordinator can review it. It takes about 15 minutes, and your answers are saved as
          you go.
        </p>
        <div className="mt-8">
          <Panel>
            <ol className="flex flex-col gap-1">
              {steps.map((s, i) => {
                const done = stepIsDone(s.slug, missing)
                return (
                  <li key={s.slug}>
                    <Link href={stepHref(s.slug)} className="flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-mist">
                      <span
                        aria-hidden
                        className={
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-base " +
                          (done ? "bg-foreground text-background" : "border border-input")
                        }
                      >
                        {done ? <Check className="size-4" /> : i + 1}
                      </span>
                      <span>{s.title}</span>
                      <span className="sr-only">{done ? "(done)" : "(to do)"}</span>
                    </Link>
                  </li>
                )
              })}
            </ol>
            <Link href="/caregiver/application" className={`${primaryLink} mt-6 w-full`}>
              {started ? "Carry on with my application" : "Start my application"}
            </Link>
          </Panel>
        </div>
      </>
    )
  }

  const { data: services } = await supabase
    .from("caregiver_services")
    .select("service_code, status, services(name)")
    .eq("caregiver_id", caregiver.id)

  const approved = caregiver.status === "approved"
  const { data: offers } = approved ? await supabase.rpc("my_offers") : { data: null }
  const openOffers = (offers ?? []).filter((o) => o.status === "sent").length
  const nextAction = !approved
    ? null
    : !caregiver.agreement_accepted_at
      ? { href: "/caregiver/agreement", label: "Read and accept the agreement", text: "You are approved. Next, accept the provider agreement, then add the bank account we pay you into." }
      : !caregiver.paystack_subaccount_code
        ? { href: "/caregiver/payouts", label: "Add my bank account", text: "Add the bank account we pay you into. Then you are ready for offers." }
        : null

  return (
    <>
      <h1 className="text-3xl">Welcome, {firstName}</h1>
      {sent && (
        <div className="mt-6">
          <FormMessage tone="info">Your application has been sent. We will contact you about the next steps.</FormMessage>
        </div>
      )}
      <div className="mt-8 flex flex-col gap-8">
        <Panel title={approved ? "You are approved" : "Your application"}>
          <p className="text-muted-foreground">Sent on {fmtDate(caregiver.application_submitted_at)}.</p>
          {nextAction ? (
            <>
              <p className="mt-3">{nextAction.text}</p>
              <Link href={nextAction.href} className={`${primaryLink} mt-5`}>
                {nextAction.label}
              </Link>
            </>
          ) : (
            <p className="mt-3">
              {approved ? "You are ready for offers. New offers will appear here." : STATUS_TEXT[caregiver.status]}
            </p>
          )}
        </Panel>

        <IdCheckPanel returned={id_check === "done"} />

        {approved && (
          <Panel title={openOffers ? `${openOffers} new ${openOffers === 1 ? "offer" : "offers"} waiting for you` : "Offers and shifts"}>
            <p className="text-muted-foreground">Accept or decline offers, then check in and out of each visit on the day.</p>
            <div className="mt-4 flex flex-wrap gap-x-6">
              <Link href="/caregiver/offers" className={openOffers ? `${primaryLink} mr-2` : textLink}>
                {openOffers ? "Answer your offers" : "Your offers"}
              </Link>
              <Link href="/caregiver/today" className={textLink}>
                Today&apos;s visits
              </Link>
              <Link href="/caregiver/earnings" className={textLink}>
                Earnings and ratings
              </Link>
            </div>
          </Panel>
        )}

        <Panel title="Your services">
          <ul className="flex flex-col gap-1">
            {(services ?? []).map((s) => (
              <li key={s.service_code} className="flex flex-wrap justify-between gap-2 py-1">
                <span>{(s.services as { name: string } | null)?.name ?? s.service_code}</span>
                <span className="text-muted-foreground">{SERVICE_STATUS[s.status]}</span>
              </li>
            ))}
          </ul>
          <Link href={stepHref("services")} className={textLink}>
            Offer another service
          </Link>
        </Panel>

        <Panel title="Your week">
          <p className="text-muted-foreground">Keep your working times and days off up to date so we only offer you shifts you can take.</p>
          <Link href="/caregiver/availability" className={textLink}>
            Change working times or add days off
          </Link>
        </Panel>

        <Panel title="Documents">
          <Link href={stepHref("documents")} className={textLink}>
            See or add documents
          </Link>
          {approved && caregiver.agreement_accepted_at && (
            <Link href="/caregiver/agreement" className={`${textLink} ml-6`}>
              Provider agreement
            </Link>
          )}
        </Panel>
      </div>
    </>
  )
}
