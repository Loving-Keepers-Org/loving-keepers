import { z } from "zod"

// Support chat pieces used in the browser and on the server: the guest token, topics and the
// message rules. Server-only parts are in ./visitor.ts.

/** Where the browser keeps a guest's random token, so they can come back to their conversations. */
export const GUEST_STORAGE_KEY = "lk_support_guest"
/** Sent with every messenger request from the browser. The server stores only its hash. */
export const GUEST_HEADER = "x-lk-support-guest"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isGuestToken(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value)
}

/** The browser's guest token, made on first use. */
export function guestToken(): string {
  try {
    const kept = window.localStorage.getItem(GUEST_STORAGE_KEY)
    if (isGuestToken(kept)) return kept
    const made = crypto.randomUUID()
    window.localStorage.setItem(GUEST_STORAGE_KEY, made)
    return made
  } catch {
    // Private browsing without storage: the conversation lasts as long as the page.
    return crypto.randomUUID()
  }
}

export const TOPICS = ["booking", "existing_booking", "applying", "caregiver", "other"] as const
export type Topic = (typeof TOPICS)[number]

/** What visitors pick from when they start a conversation. */
export const TOPIC_CHOICE: Record<Topic, string> = {
  booking: "I'm looking for care for someone",
  existing_booking: "I have a request or booking already",
  applying: "I want to work as a caregiver",
  caregiver: "I'm a Loving Keepers caregiver",
  other: "Something else",
}

/** How the topic is shown to staff in the inbox. */
export const TOPIC_LABEL: Record<Topic, string> = {
  booking: "New family",
  existing_booking: "Family with a booking",
  applying: "Caregiver applicant",
  caregiver: "Caregiver",
  other: "Other",
}

export const MAX_MESSAGE = 4000

const body = z
  .string()
  .trim()
  .min(1, { error: "Write a message" })
  .max(MAX_MESSAGE, { error: `Keep it under ${MAX_MESSAGE} characters` })

export const startSchema = z.object({
  body,
  topic: z.enum(TOPICS),
  guestName: z.string().trim().max(120).optional(),
  guestEmail: z.union([z.literal(""), z.email({ error: "Check the email address" }).max(200)]).optional(),
  page: z.string().max(200).optional(),
})
export type StartInput = z.infer<typeof startSchema>

export const replySchema = z.object({ body })

/** A conversation as the visitor sees it. */
export type VisitorConversation = {
  id: string
  status: "open" | "closed"
  topic: Topic
  lastMessageAt: string
  preview: string
  lastSender: "visitor" | "staff" | "system" | null
  unread: number
}

/** A message as the visitor sees it: staff by first name only. */
export type VisitorMessage = {
  id: string
  sender: "visitor" | "staff" | "system"
  body: string
  createdAt: string
  staffName: string | null
}
