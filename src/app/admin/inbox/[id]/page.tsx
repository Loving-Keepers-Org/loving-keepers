import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cn } from "cn"
import { AdminNav } from "@/components/admin/admin-nav"
import { AutoRefresh, ChatOwnerSelect, ChatReplyForm, ChatStatusButton, ScrollToEnd } from "@/components/admin/support-controls"
import { Panel } from "@/components/caregiver/wizard-shell"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { TOPIC_LABEL } from "@/lib/support/shared"
import { PLACEMENT_STATUS_LABEL } from "@/lib/admin/placements"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Conversation | Loving Keepers admin" }

const ROLE = { family: "Family", caregiver: "Caregiver", coordinator: "Coordinator", admin: "Admin" } as const
const REQUEST_STATUS: Record<string, string> = {
  requested: "To match",
  shortlisted: "Choosing a caregiver",
  booked: "Booked",
  no_match: "No match",
  cancelled: "Cancelled",
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const isAdmin = access.session.profile.role === "admin"

  const supabase = await createClient()
  const [{ data: c }, { data: messages }, { data: staff }] = await Promise.all([
    supabase
      .from("support_conversations")
      .select(
        "*, person:profiles!support_conversations_profile_id_fkey(id, full_name, role, email, phone, country), owner:profiles!support_conversations_owner_id_fkey(id, full_name), closer:profiles!support_conversations_closed_by_fkey(full_name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("support_messages")
      .select("id, sender, body, created_at, staff:profiles!support_messages_sender_profile_id_fkey(full_name)")
      .eq("conversation_id", id)
      .order("created_at")
      .limit(1000),
    supabase.from("profiles").select("id, full_name").in("role", ["coordinator", "admin"]).eq("status", "active").order("full_name"),
  ])
  if (!c) notFound()

  // What else we know about them, to answer without asking twice.
  const person = c.person
  const [{ data: requests }, { data: caregiver }] = await Promise.all([
    person?.role === "family"
      ? supabase
          .from("booking_requests")
          .select("id, status, start_at, service_code")
          .eq("family_profile_id", person.id)
          .order("created_at", { ascending: false })
          .limit(4)
      : Promise.resolve({ data: null }),
    person?.role === "caregiver"
      ? supabase.from("caregivers").select("id, status").eq("profile_id", person.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const { data: placement } = await supabase.from("placement_enquiries").select("id, status").eq("conversation_id", c.id).maybeSingle()
  const name = person?.full_name || c.guest_name || c.guest_email || "Visitor"
  const closed = c.status === "closed"

  return (
    <>
      <AdminNav current="inbox" />
      <AutoRefresh seconds={8} markRead={c.id} />
      <Link href="/admin/inbox" className="inline-flex min-h-11 items-center underline underline-offset-4">
        Back to the inbox
      </Link>
      <h1 className="mt-2 text-3xl">{name}</h1>
      <p className="mt-2 text-lg">
        {person ? ROLE[person.role] : "Guest, not signed in"} · {TOPIC_LABEL[c.topic]} · {closed ? "Closed" : "Open"}
      </p>

      <div className="mt-8 flex flex-col gap-8">
        <section aria-labelledby="messages-heading" className="rounded-xl bg-card">
          <h2 id="messages-heading" className="sr-only">
            Messages
          </h2>
          <ol className="flex max-h-[34rem] flex-col gap-3 overflow-y-auto p-5 sm:p-6">
            {(messages ?? []).map((m) =>
              m.sender === "system" ? (
                <li key={m.id} className="mx-auto max-w-[90%] rounded-xl bg-mist px-4 py-2 text-center text-base text-muted-foreground">
                  Automatic note to them: {m.body}
                </li>
              ) : (
                <li key={m.id} className={cn("flex max-w-[85%] flex-col", m.sender === "staff" ? "ml-auto items-end" : "items-start")}>
                  <span
                    className={cn(
                      "rounded-2xl px-4 py-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]",
                      m.sender === "staff" ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-surface ring-1 ring-line",
                    )}
                  >
                    {m.body}
                  </span>
                  <span className="mt-1 text-base text-muted-foreground">
                    {m.sender === "staff" ? (m.staff?.full_name ?? "Staff") : name} · {lagosDateTime(m.created_at)}
                  </span>
                </li>
              ),
            )}
            <ScrollToEnd count={messages?.length ?? 0} />
          </ol>
          <div className="border-t border-line p-5 sm:p-6">
            <ChatReplyForm id={c.id} closed={closed} />
          </div>
        </section>

        <Panel title="About them">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            {person ? (
              <>
                <dt className="font-bold">Account</dt>
                <dd>
                  {isAdmin ? (
                    <Link href={`/admin/people/${person.id}`} className="underline underline-offset-4">
                      {person.full_name}
                    </Link>
                  ) : (
                    person.full_name
                  )}
                  , {ROLE[person.role].toLowerCase()}
                  {person.country ? `, ${person.country}` : ""}
                </dd>
                {person.email && (
                  <>
                    <dt className="font-bold">Email</dt>
                    <dd>
                      <a href={`mailto:${person.email}`} className="underline underline-offset-4">
                        {person.email}
                      </a>
                    </dd>
                  </>
                )}
                {person.phone && (
                  <>
                    <dt className="font-bold">Phone</dt>
                    <dd>
                      <a href={`tel:${person.phone}`} className="underline underline-offset-4">
                        {person.phone}
                      </a>
                    </dd>
                  </>
                )}
              </>
            ) : (
              <>
                <dt className="font-bold">Email</dt>
                <dd>
                  {c.guest_email ? (
                    <a href={`mailto:${c.guest_email}`} className="underline underline-offset-4">
                      {c.guest_email}
                    </a>
                  ) : (
                    "Not given. They only see replies in the chat, on the device they used."
                  )}
                </dd>
              </>
            )}
            {requests && (
              <>
                <dt className="font-bold">Requests</dt>
                <dd>
                  {requests.length ? (
                    <ul>
                      {requests.map((r) => (
                        <li key={r.id}>
                          <Link href={`/admin/requests/${r.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                            {r.service_code.replaceAll("_", " ")}, {lagosDateTime(r.start_at)}, {(REQUEST_STATUS[r.status] ?? r.status).toLowerCase()}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "None yet"
                  )}
                </dd>
              </>
            )}
            {caregiver && (
              <>
                <dt className="font-bold">Caregiver file</dt>
                <dd>
                  <Link href={`/admin/caregivers/${caregiver.id}`} className="underline underline-offset-4">
                    Open their file
                  </Link>{" "}
                  ({caregiver.status.replaceAll("_", " ")})
                </dd>
              </>
            )}
            <dt className="font-bold">Started</dt>
            <dd>
              {lagosDateTime(c.created_at)}
              {c.started_on ? ` on ${c.started_on}` : ""}
            </dd>
            {closed && c.closed_at && (
              <>
                <dt className="font-bold">Closed</dt>
                <dd>
                  {lagosDateTime(c.closed_at)}
                  {c.closer?.full_name ? ` by ${c.closer.full_name}` : ""}
                </dd>
              </>
            )}
          </dl>
        </Panel>

        <Panel title="Manage">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,18rem)_auto] sm:items-end">
            <ChatOwnerSelect id={c.id} ownerId={c.owner?.id ?? null} staff={(staff ?? []).map((s) => ({ id: s.id, name: s.full_name || "Staff member" }))} />
            <div>
              <ChatStatusButton id={c.id} closed={closed} />
            </div>
          </div>
          {placement && (
            <p className="mt-4">
              This is a custom placement enquiry ({PLACEMENT_STATUS_LABEL[placement.status].toLowerCase()}).{" "}
              <Link href={`/admin/placements/${placement.id}`} className="font-bold underline underline-offset-4">
                Track it in Placements
              </Link>
            </p>
          )}
          {isAdmin && !placement && (person?.email || c.guest_email) && (person?.role ?? "family") === "family" && (
            <p className="mt-4">
              Care that the plans don&apos;t fit?{" "}
              <Link href={`/admin/quotes/new?conversation=${c.id}`} className="font-bold underline underline-offset-4">
                Write them a quote
              </Link>
            </p>
          )}
        </Panel>
      </div>
    </>
  )
}
