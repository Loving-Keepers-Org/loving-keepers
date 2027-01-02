import { Baby, BookOpen, ClipboardList, HeartHandshake, Home, Hospital, Plane, Puzzle, Smile, Users, type LucideIcon } from "lucide-react"
import { slugify } from "@/lib/blog/content"

// How blog topics look and where they lead. Topics are the tags editors type, so anything new
// falls back to a plain book icon and no linked service.

const ICONS: Record<string, LucideIcon> = {
  "Elderly care": HeartHandshake,
  "Mother and baby": Baby,
  "Hospital support": Hospital,
  Childcare: Smile,
  "Special needs": Puzzle,
  "Care from abroad": Plane,
  "Home safety": Home,
  "Planning care": ClipboardList,
  "Family carers": Users,
}

/** A topic's address is its tag as a slug: "Elderly care" is /blog/topic/elderly-care. */
export function topicHref(tag: string) {
  return `/blog/topic/${slugify(tag)}`
}

export function topicIcon(tag: string | undefined): LucideIcon {
  return (tag && ICONS[tag]) || BookOpen
}

/** The service a topic's readers most likely need, as a service code. */
const SERVICE_FOR_TOPIC: Record<string, string> = {
  "Elderly care": "companionship",
  "Care from abroad": "companionship",
  "Mother and baby": "postpartum",
  "Hospital support": "appointment_accompaniment",
  Childcare: "childcare",
  "Special needs": "special_needs_companion",
  "Home safety": "personal_care",
}

/** The service for the first of these tags that has one. */
export function serviceForTags(tags: string[]): string | null {
  for (const t of tags) if (SERVICE_FOR_TOPIC[t]) return SERVICE_FOR_TOPIC[t]
  return null
}

/** The guides we suggest to families new to arranging care, in reading order. Missing ones are skipped. */
export const START_HERE = ["signs-your-parent-needs-help-at-home", "how-to-choose-a-caregiver-for-an-elderly-parent", "how-to-write-a-care-plan"]
