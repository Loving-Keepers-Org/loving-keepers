import { z } from "zod"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { normalisePhone } from "@/lib/phone"

// Families who need care where Loving Keepers doesn't work yet (from /book). Checked in the browser
// and again on the server.

export const careWaitlistSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(120),
  email: z.email({ error: "Enter an email address we can write to" }).max(200),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || normalisePhone(v) !== null, { error: "Check the phone number and its country code" }),
  state: z.enum(NIGERIAN_STATES, { error: "Choose the state" }),
  area: z.string().trim().min(2, { error: "Enter the town or area" }).max(120),
  serviceCode: z.string().regex(/^[a-z_]{2,40}$/).or(z.literal("")),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  consent: z.literal(true, { error: "Tick the box so we can email you" }),
  /** Hidden from people; bots fill it in. */
  website: z.string().max(0).optional(),
})

export type CareWaitlistInput = z.input<typeof careWaitlistSchema>
