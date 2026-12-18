import { NextResponse } from "next/server"
import { kickOutbox } from "@/lib/notify/outbox"
import { clientIp, overLimit, waitMessage } from "@/lib/security/rate-limit"
import { replySchema } from "@/lib/support/shared"
import { conversationMessages, ownConversation, resolveVisitor, toVisitorConversation, visitorKey } from "@/lib/support/visitor"
import { createAdminClient } from "@/lib/supabase/admin"

// One of the visitor's conversations: read it (which marks staff replies as seen), or add a message.
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  const visitor = await resolveVisitor(request)
  const conversation = await ownConversation(visitor, (await params).id)
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 })
  try {
    const messages = await conversationMessages(conversation.id)
    if (conversation.unread_visitor > 0) {
      await createAdminClient().from("support_conversations").update({ unread_visitor: 0 }).eq("id", conversation.id)
    }
    return NextResponse.json({ conversation: { ...toVisitorConversation(conversation), unread: 0 }, messages })
  } catch {
    return NextResponse.json({ error: "Messages could not be loaded. Try again in a moment." }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: Params) {
  const parsed = replySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your message" }, { status: 400 })

  const visitor = await resolveVisitor(request)
  const conversation = await ownConversation(visitor, (await params).id)
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 })

  const wait = await overLimit([
    { name: "supportIp", key: await clientIp() },
    { name: "supportVisitor", key: visitorKey(visitor)! },
  ])
  if (wait) return NextResponse.json({ error: waitMessage(wait) }, { status: 429 })

  // A message on a closed conversation reopens it (the database does that).
  const { data: message, error } = await createAdminClient()
    .from("support_messages")
    .insert({ conversation_id: conversation.id, sender: "visitor", sender_profile_id: visitor.profileId, body: parsed.data.body })
    .select("id, sender, body, created_at")
    .single()
  if (error || !message) return NextResponse.json({ error: "Your message could not be sent. Try again in a moment." }, { status: 500 })
  kickOutbox()
  return NextResponse.json({ message: { id: message.id, sender: message.sender, body: message.body, createdAt: message.created_at, staffName: null } })
}
