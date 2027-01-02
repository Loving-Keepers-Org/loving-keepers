import type { Metadata } from "next"
import Link from "next/link"
import { Pager } from "@/components/admin/pager"
import { paging } from "@/lib/admin/paging"
import { cn } from "cn"
import { AutoRefresh } from "@/components/admin/support-controls"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { requireArea } from "@/lib/auth/session"
import { lagosDateTime } from "@/lib/dates"
import { TOPIC_LABEL } from "@/lib/support/shared"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Inbox | Loving Keepers admin" }

const SHOW = { waiting: "Waiting for a reply", open: "Open", closed: "Closed", all: "All" } as const
type Show = keyof typeof SHOW
const ROLE = { family: "Customer", caregiver: "Caregiver", coordinator: "Staff", admin: "Staff" } as const

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requireArea("admin")
  if (!access.allowed) return null
  const sp = await searchParams
  const show: Show = sp.show && sp.show in SHOW ? (sp.show as Show) : "waiting"
  const owner = sp.owner === "me" || sp.owner === "none" ? sp.owner : ""
  const pg = paging(sp.page)

  const supabase = await createClient()
  let query = supabase
    .from("support_conversations")
    .select(
      "id, topic, status, guest_name, guest_email, last_message_at, last_message_preview, last_sender, unread_staff, person:profiles!support_conversations_profile_id_fkey(full_name, role), owner:profiles!support_conversations_owner_id_fkey(full_name)",
      { count: "exact" },
    )
    .order("last_message_at", { ascending: false })
    .order("id")
    .range(pg.from, pg.to)
  if (show === "waiting") query = query.eq("status", "open").eq("last_sender", "visitor")
  if (show === "open") query = query.eq("status", "open")
  if (show === "closed") query = query.eq("status", "closed")
  if (owner === "me") query = query.eq("owner_id", access.session.profile.id)
  if (owner === "none") query = query.is("owner_id", null)
  const { data: rows, error, count: total } = await query

  return (
    <>
      <AutoRefresh seconds={20} />
      <h1 className="text-3xl">Help chat inbox</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Messages from the chat on the website and in the family and caregiver apps. Replies show in their chat and are emailed to them if
        they have left.
      </p>

      <form method="get" className="mt-6 grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-3 sm:items-end">
        <div className="float-field" data-float="auto">
          <Label htmlFor="show" className="float-label">Show</Label>
          <Select id="show" name="show" defaultValue={show}>
            {Object.entries(SHOW).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="float-field" data-float="auto">
          <Label htmlFor="owner" className="float-label">Owner</Label>
          <Select id="owner" name="owner" defaultValue={owner}>
            <option value="">Anyone</option>
            <option value="me">Mine</option>
            <option value="none">No owner yet</option>
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Show conversations
        </Button>
      </form>

      {error ? (
        <p role="alert" className="mt-6 font-bold text-destructive">
          The inbox could not be loaded. Refresh the page.
        </p>
      ) : !rows?.length ? (
        <p className="mt-6 rounded-xl bg-card p-6 text-muted-foreground">
          {show === "waiting" ? "Nobody is waiting for a reply." : "No conversations match."}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((c) => {
            const name = c.person?.full_name || c.guest_name || c.guest_email || "Visitor"
            const who = c.person ? ROLE[c.person.role] : "Guest"
            return (
              <li key={c.id}>
                <Link
                  href={`/admin/inbox/${c.id}`}
                  className={cn(
                    "flex flex-col gap-1 rounded-xl bg-card p-5 hover:ring-foreground focus-visible:outline-3 focus-visible:outline-ring",
                    c.unread_staff > 0 ? "ring-2 ring-accent" : "ring-1 ring-border",
                  )}
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="text-lg font-bold">
                      {name}
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {who} · {TOPIC_LABEL[c.topic]}
                      </span>
                    </span>
                    {c.unread_staff > 0 && (
                      <span className="rounded-full bg-accent px-2.5 py-0.5 text-base font-bold text-white">{c.unread_staff} new</span>
                    )}
                  </span>
                  <span className="line-clamp-2">
                    {c.last_sender === "staff" ? "Reply: " : ""}
                    {c.last_message_preview}
                  </span>
                  <span className="text-base text-muted-foreground">
                    {c.status === "closed" ? "Closed" : c.last_sender === "visitor" ? "Waiting for a reply" : "Answered"} · {lagosDateTime(c.last_message_at)} ·{" "}
                    {c.owner?.full_name ? `owner ${c.owner.full_name}` : "no owner yet"}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <Pager path="/admin/inbox" params={{ show, owner }} page={pg.page} size={pg.size} total={total ?? 0} noun="conversations" />
    </>
  )
}
