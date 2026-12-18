import { NextResponse } from "next/server"
import { kickOutbox } from "@/lib/notify/outbox"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { startSchema } from "@/lib/support/shared"
import { listConversations, resolveVisitor, toVisitorConversation, visitorKey } from "@/lib/support/visitor"
import { createAdminClient } from "@/lib/supabase/admin"

// The messenger's conversations: list the visitor's own, or start a new one.
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const visitor = await resolveVisitor(request)
  try {
    return NextResponse.json({ conversations: await listConversations(visitor), signedIn: !!visitor.profileId, firstName: visitor.firstName })
  } catch {
    return NextResponse.json({ error: "Your messages could not be loaded. Try again in a moment." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const parsed = startSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your message" }, { status: 400 })

  const visitor = await resolveVisitor(request)
  const key = visitorKey(visitor)
  if (!key) return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 })

  const ip = await clientIp()
  const wait = await overLimit([
    { name: "supportStartIp", key: ip },
    { name: "supportIp", key: ip },
    { name: "supportVisitor", key },
  ])
  if (wait) return NextResponse.json({ error: waitMessage(wait) }, { status: 429 })

  const d = parsed.data
  const guest = !visitor.profileId
  const db = createAdminClient()
  const { data: created, error } = await db
    .from("support_conversations")
    .insert({
      profile_id: visitor.profileId,
      guest_key_hash: guest ? visitor.guestHash : null,
      guest_name: guest ? d.guestName || null : null,
      guest_email: guest ? d.guestEmail || null : null,
      topic: d.topic,
      started_on: d.page?.startsWith("/") ? d.page : null,
    })
    .select("id")
    .single()
  if (error || !created) return NextResponse.json({ error: "Your message could not be sent. Try again in a moment." }, { status: 500 })

  const name = visitor.firstName ?? d.guestName?.split(/\s+/)[0]
  const followUp = guest
    ? d.guestEmail
      ? `We'll reply here, and by email to ${d.guestEmail} if you've left the page.`
      : "We'll reply here. Keep this page open, or come back to it on this device to see our answer."
    : "We'll reply here and email you when we do."
  // The note goes just after the visitor's message, so the two always show in that order.
  const sentAt = Date.now()
  const { error: sendError } = await db.from("support_messages").insert([
    { conversation_id: created.id, sender: "visitor", sender_profile_id: visitor.profileId, body: d.body, created_at: new Date(sentAt).toISOString() },
    {
      conversation_id: created.id,
      sender: "system",
      created_at: new Date(sentAt + 1).toISOString(),
      body: `Thanks${name ? `, ${name}` : ""}. A Loving Keepers coordinator has your message. ${followUp}`,
    },
  ])
  if (sendError) {
    await db.from("support_conversations").delete().eq("id", created.id)
    return NextResponse.json({ error: "Your message could not be sent. Try again in a moment." }, { status: 500 })
  }
  kickOutbox()

  const { data: row } = await db
    .from("support_conversations")
    .select("id, status, topic, last_message_at, last_message_preview, last_sender, unread_visitor, profile_id, guest_key_hash")
    .eq("id", created.id)
    .single()
  return NextResponse.json({ conversation: row ? toVisitorConversation(row) : { id: created.id } })
}
