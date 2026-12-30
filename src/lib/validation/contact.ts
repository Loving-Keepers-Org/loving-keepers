import { z } from "zod"
import { normalisePhone } from "@/lib/phone"

// The contact form (/contact). Checked in the browser and again on the server. Messages arrive in the
// admin Inbox as help chat conversations, so the team answers them in one place.

/** Reasons for contact, from the handover document, and the help chat topic each one files under. */
export const CONTACT_REASONS = {
  caregiver: { label: "I need a caregiver", about: "finding a caregiver", topic: "booking" },
  hospital: { label: "I need hospital support", about: "hospital support", topic: "booking" },
  placement: { label: "I want a custom caregiver placement", about: "custom caregiver placement", topic: "booking" },
  pricing: { label: "I want to ask about pricing", about: "pricing", topic: "booking" },
  quote: { label: "I need overnight care or a custom quote", about: "a custom quote", topic: "booking" },
  dementia_night: { label: "I need night-time supervision for someone with dementia", about: "night-time dementia supervision", topic: "booking" },
  care_circle: { label: "I am interested in Family Care Circle", about: "Family Care Circle", topic: "other" },
  join: { label: "I want to become a caregiver", about: "becoming a caregiver", topic: "applying" },
  existing: { label: "I have a question about an existing booking", about: "an existing booking", topic: "existing_booking" },
  other: { label: "Something else", about: "your enquiry", topic: "other" },
} as const

export type ContactReason = keyof typeof CONTACT_REASONS

export const contactSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  email: z.email({ error: "Enter an email address we can reply to" }).max(200),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || normalisePhone(v) !== null, { error: "Check the phone number and its country code" }),
  location: z.string().trim().max(120, { error: "Keep it under 120 characters" }),
  reason: z.enum(Object.keys(CONTACT_REASONS) as [ContactReason, ...ContactReason[]], { error: "Choose a reason" }),
  message: z.string().trim().min(10, { error: "Tell us a little more" }).max(3000, { error: "Keep it under 3,000 characters" }),
  /** The browser's help chat token, so the conversation also appears in their help chat. */
  guestToken: z.string().max(64).optional(),
  /** Hidden from people; bots fill it in. */
  website: z.string().max(0).optional(),
})

export type ContactInput = z.infer<typeof contactSchema>
