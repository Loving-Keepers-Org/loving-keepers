"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireArea } from "@/lib/auth/session"
import { kickOutbox } from "@/lib/notify/outbox"
import { replySchema } from "@/lib/support/shared"
import { createClient } from "@/lib/supabase/server"
import type { ActionResult } from "@/lib/validation/auth"

// Help chat replies and housekeeping. Each runs as the signed-in coordinator or admin (two-step
// sign-in); row level security lets only staff reply, and only as themselves.

const uuid = z.uuid()
const FAILED: ActionResult = { ok: false, message: "That did not save. Refresh the page and try again." }

async function staff() {
  const access = await requireArea("admin")
  if (!access.allowed) throw new Error("Staff only")
  return { supabase: await createClient(), me: access.session.profile.id }
}

function refresh(id: string) {
  revalidatePath(`/admin/inbox/${id}`)
  revalidatePath("/admin/inbox")
  revalidatePath("/admin")
}

export async function replyToChat(id: string, input: { body: string; close: boolean }): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return FAILED
  const parsed = replySchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: { body: parsed.error.issues[0]?.message ?? "Write a reply" } }
  const { supabase, me } = await staff()
  const { error } = await supabase.from("support_messages").insert({ conversation_id: id, sender: "staff", sender_profile_id: me, body: parsed.data.body })
  if (error) return FAILED
  // Whoever answers first takes the conversation, unless someone already has it.
  await supabase.from("support_conversations").update({ owner_id: me }).eq("id", id).is("owner_id", null)
  if (input.close) await supabase.from("support_conversations").update({ status: "closed" }).eq("id", id)
  kickOutbox() // email the visitor the reply
  refresh(id)
  return { ok: true }
}

export async function setChatStatus(id: string, status: "open" | "closed"): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || !["open", "closed"].includes(status)) return FAILED
  const { supabase } = await staff()
  const { error } = await supabase.from("support_conversations").update({ status }).eq("id", id)
  if (error) return FAILED
  refresh(id)
  return { ok: true }
}

export async function setChatOwner(id: string, ownerId: string | null): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || (ownerId !== null && !uuid.safeParse(ownerId).success)) return FAILED
  const { supabase } = await staff()
  const { error } = await supabase.from("support_conversations").update({ owner_id: ownerId }).eq("id", id)
  if (error) return FAILED
  refresh(id)
  return { ok: true }
}

export async function markChatRead(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return
  const { supabase } = await staff()
  await supabase.from("support_conversations").update({ unread_staff: 0 }).eq("id", id).gt("unread_staff", 0)
}
