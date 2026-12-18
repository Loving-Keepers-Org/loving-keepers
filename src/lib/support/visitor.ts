import "server-only"
import { createHash } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { GUEST_HEADER, isGuestToken, type VisitorConversation, type VisitorMessage } from "./shared"

// Who is using the messenger. Signed-in people are known by their profile; guests by the hash of the
// token their browser keeps. Visitors' reads and writes use the service role (guests have no database
// identity), so every query here is limited to the visitor's own conversations.

export type Visitor = {
  profileId: string | null
  firstName: string | null
  /** SHA-256 of the guest token, if the browser sent one. */
  guestHash: string | null
}

export function hashGuestToken(token: string): string {
  return createHash("sha256").update(`support-guest:${token}`).digest("hex")
}

export async function resolveVisitor(request: Request): Promise<Visitor> {
  const token = request.headers.get(GUEST_HEADER)
  const guestHash = isGuestToken(token) ? hashGuestToken(token) : null

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { profileId: null, firstName: null, guestHash }

  const { data: profile } = await supabase.from("profiles").select("id, full_name, status").eq("user_id", user.id).maybeSingle()
  if (!profile || profile.status !== "active") return { profileId: null, firstName: null, guestHash }
  return { profileId: profile.id, firstName: profile.full_name.trim().split(/\s+/)[0] || null, guestHash }
}

/** The key the rate limits count against. */
export function visitorKey(v: Visitor): string | null {
  return v.profileId ? `p:${v.profileId}` : v.guestHash ? `g:${v.guestHash}` : null
}

const CONVERSATION_COLUMNS = "id, status, topic, last_message_at, last_message_preview, last_sender, unread_visitor, profile_id, guest_key_hash"

type ConversationRow = {
  id: string
  status: "open" | "closed"
  topic: VisitorConversation["topic"]
  last_message_at: string
  last_message_preview: string
  last_sender: VisitorConversation["lastSender"]
  unread_visitor: number
  profile_id: string | null
  guest_key_hash: string | null
}

export function toVisitorConversation(c: ConversationRow): VisitorConversation {
  return {
    id: c.id,
    status: c.status,
    topic: c.topic,
    lastMessageAt: c.last_message_at,
    preview: c.last_message_preview,
    lastSender: c.last_sender,
    unread: c.unread_visitor,
  }
}

/**
 * The visitor's conversations, newest first. When someone signs in on a browser where they chatted
 * as a guest, those conversations move to their account.
 */
export async function listConversations(v: Visitor): Promise<VisitorConversation[]> {
  const db = createAdminClient()
  if (v.profileId && v.guestHash) {
    await db
      .from("support_conversations")
      .update({ profile_id: v.profileId })
      .eq("guest_key_hash", v.guestHash)
      .is("profile_id", null)
  }
  let query = db.from("support_conversations").select(CONVERSATION_COLUMNS).order("last_message_at", { ascending: false }).limit(20)
  if (v.profileId) query = query.eq("profile_id", v.profileId)
  else if (v.guestHash) query = query.eq("guest_key_hash", v.guestHash)
  else return []
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []).map(toVisitorConversation)
}

/** One of the visitor's conversations, or null if it is not theirs. */
export async function ownConversation(v: Visitor, id: string): Promise<ConversationRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || (!v.profileId && !v.guestHash)) return null
  const { data } = await createAdminClient().from("support_conversations").select(CONVERSATION_COLUMNS).eq("id", id).maybeSingle()
  if (!data) return null
  const mine = (v.profileId && data.profile_id === v.profileId) || (v.guestHash && data.guest_key_hash === v.guestHash)
  return mine ? data : null
}

export async function conversationMessages(id: string): Promise<VisitorMessage[]> {
  const { data, error } = await createAdminClient()
    .from("support_messages")
    .select("id, sender, body, created_at, staff:profiles!support_messages_sender_profile_id_fkey(full_name)")
    .eq("conversation_id", id)
    .order("created_at")
    .limit(500)
  if (error) throw new Error(error.message)
  return (data ?? []).map((m) => ({
    id: m.id,
    sender: m.sender,
    body: m.body,
    createdAt: m.created_at,
    staffName: m.sender === "staff" ? m.staff?.full_name?.trim().split(/\s+/)[0] || null : null,
  }))
}
