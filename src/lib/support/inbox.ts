import "server-only"
import { randomUUID } from "node:crypto"
import { kickOutbox } from "@/lib/notify/outbox"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { isGuestToken, type Topic } from "./shared"
import { hashGuestToken } from "./visitor"

// Forms on the public site (contact, custom placement) arrive in the admin Inbox as help chat
// conversations: the coordinators are emailed, can assign and close them, and their reply reaches
// the sender by email. The sender gets an acknowledgement email straight away.

/** The signed-in, active profile, if any. */
export async function currentProfileId(): Promise<string | null> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return null
    const { data: profile } = await supabase.from("profiles").select("id, status").eq("user_id", user.id).maybeSingle()
    return profile?.status === "active" ? profile.id : null
  } catch {
    return null
  }
}

/** Returns the new conversation's id, or null if it could not be saved. */
export async function sendToInbox(m: {
  profileId: string | null
  /** The browser's help chat token, so the conversation also appears in its help chat. */
  guestToken?: string
  name: string
  email: string
  topic: Topic
  startedOn: string
  body: string
  /** The note shown under the message in the help chat. */
  note: string
  ack: { template: "contact_received" | "placement_enquiry_received" | "custom_care_received"; payload: Record<string, string> }
}): Promise<string | null> {
  const db = createAdminClient()
  const { data: created, error } = await db
    .from("support_conversations")
    .insert({
      profile_id: m.profileId,
      // Without the browser's token, a fresh one: the reply still reaches them by email.
      guest_key_hash: m.profileId ? null : hashGuestToken(isGuestToken(m.guestToken) ? m.guestToken : randomUUID()),
      guest_name: m.profileId ? null : m.name,
      guest_email: m.profileId ? null : m.email,
      topic: m.topic,
      started_on: m.startedOn,
    })
    .select("id")
    .single()
  if (error || !created) return null

  const sentAt = Date.now()
  const { error: sendError } = await db.from("support_messages").insert([
    { conversation_id: created.id, sender: "visitor", sender_profile_id: m.profileId, body: m.body.slice(0, 4000), created_at: new Date(sentAt).toISOString() },
    { conversation_id: created.id, sender: "system", created_at: new Date(sentAt + 1).toISOString(), body: m.note },
  ])
  if (sendError) {
    await db.from("support_conversations").delete().eq("id", created.id)
    return null
  }
  await db.from("notifications").insert({
    profile_id: null,
    channel: "email",
    template: m.ack.template,
    payload: { to_first: m.name.split(/\s+/)[0], ...m.ack.payload },
    to_address: m.email,
    dedupe_key: `${m.ack.template}:${created.id}`,
  })
  kickOutbox()
  return created.id
}
