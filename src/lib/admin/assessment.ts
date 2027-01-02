import { z } from "zod"

// The interview and practical assessment scoring sheets used in Admin › Caregivers. Every
// applicant gets the core questions and tasks, plus those for the services they applied for, so
// each reviewer assesses the same way. Pure: used by the review panel and the server action alike.
//
// Changing a question? Add a new key rather than rewording an old one: saved sheets keep the keys
// they were scored with, and SHEET_VERSION says which wording they saw.

export const SHEET_VERSION = 1

export type AssessmentKind = "interview" | "practical"

/** Which services an item applies to: "all", or service codes from the services table. */
type For = "all" | readonly string[]

export type SheetItem = { key: string; title: string; prompt: string; lookFor: string; for: For }

const ELDERLY = ["companionship", "personal_care", "domestic_help"] as const
const CHILDREN = ["childcare", "postpartum"] as const

export const INTERVIEW_QUESTIONS: SheetItem[] = [
  {
    key: "background",
    title: "Experience",
    prompt: "Tell me about the care work you have done. Who did you look after, and what did a normal day involve?",
    lookFor: "Matches the application and references. Specific people, tasks and routines, not general claims.",
    for: "all",
  },
  {
    key: "difficult",
    title: "A difficult moment",
    prompt: "Tell me about a time someone you cared for refused help or was difficult. What did you do?",
    lookFor: "Patience and respect. Explains and offers choices; never forces, shouts or threatens.",
    for: "all",
  },
  {
    key: "unwell",
    title: "Noticing a change",
    prompt: "Tell me about a time you noticed someone was unwell or something wasn't right.",
    lookFor: "Noticed early, stayed calm, told the family or called for help. Didn't wait or guess.",
    for: "all",
  },
  {
    key: "limits",
    title: "Knowing the limits",
    prompt: "A family member asks you to give an injection or change a wound dressing. What do you say?",
    lookFor: "Declines politely and explains it isn't part of the role; suggests the family asks a qualified professional.",
    for: "all",
  },
  {
    key: "honesty",
    title: "Honesty",
    prompt: "You find money or jewellery left out, or the family offers you cash to work for them directly instead of through us. What do you do?",
    lookFor: "Leaves valuables alone and mentions them. Says no to side arrangements and tells us.",
    for: "all",
  },
  {
    key: "updates",
    title: "Keeping the family informed",
    prompt: "How do you keep a family up to date while you look after their relative?",
    lookFor: "Regular, factual updates; reports anything unusual straight away; keeps private matters private.",
    for: "all",
  },
  {
    key: "reliability",
    title: "Reliability and boundaries",
    prompt: "What do you do if you're running late or can't come? How do you use your phone on a shift?",
    lookFor: "Warns early, never just doesn't show up. Phone kept for the job; no photos or posts about clients.",
    for: "all",
  },
  {
    key: "dignity",
    title: "Dignity in personal care",
    prompt: "How do you help someone wash or dress while keeping their dignity?",
    lookFor: "Asks first, explains each step, covers the person, lets them do what they can.",
    for: ["personal_care", "companionship"],
  },
  {
    key: "baby_unwell",
    title: "A baby who seems unwell",
    prompt: "A baby has a fever or won't feed. What do you do?",
    lookFor: "Tells the parents straight away and encourages them to get the baby seen. Doesn't give medicine on their own.",
    for: CHILDREN,
  },
  {
    key: "child_upset",
    title: "A child who is overwhelmed",
    prompt: "How would you calm a child who is very upset or overwhelmed? How would you learn their routine and triggers?",
    lookFor: "Stays calm, lowers noise and demands, follows what the family says works, asks the family first.",
    for: ["special_needs_companion", "childcare"],
  },
  {
    key: "ward",
    title: "On a hospital ward",
    prompt: "You're sitting with someone in hospital overnight. What can you do, what can't you do, and how do you raise a concern?",
    lookFor: "Company, comfort and fetching the staff. Leaves care tasks to the ward. Tells the nurses and the family about concerns.",
    for: ["appointment_accompaniment"],
  },
]

export const PRACTICAL_STATIONS: SheetItem[] = [
  {
    key: "hygiene",
    title: "Hand washing and gloves",
    prompt: "Wash your hands as you would before helping someone eat, then put on and take off a pair of gloves.",
    lookFor: "Covers every part of the hands for about 20 seconds. Takes gloves off without touching the outside.",
    for: "all",
  },
  {
    key: "emergency",
    title: "Emergency scenario",
    prompt: "“She has fallen and is on the floor” or “He is confused and short of breath.” Talk and act it through.",
    lookFor: "Stays calm, doesn't lift someone who may be hurt, calls for help and the emergency number, tells the family.",
    for: "all",
  },
  {
    key: "handover",
    title: "Written handover",
    prompt: "Write three or four lines for the family about today's visit.",
    lookFor: "Clear, factual and readable. Notes anything unusual.",
    for: "all",
  },
  {
    key: "bls",
    title: "Chest compressions",
    prompt: "Show 30 seconds of chest compressions on a cushion.",
    lookFor: "Hands in the centre of the chest, arms straight, a steady fast rhythm. Matches their BLS certificate.",
    for: "all",
  },
  {
    key: "moving",
    title: "Helping someone stand and walk",
    prompt: "Help a person (the assessor) stand up from a chair and walk a few steps.",
    lookFor: "Explains first, safe hand positions, never pulls by the arms, lets the person set the pace.",
    for: ELDERLY,
  },
  {
    key: "baby_handling",
    title: "Holding and settling a baby",
    prompt: "With the doll: pick up, hold, wind and settle the baby.",
    lookFor: "Supports the head and neck at all times. Calm and gentle.",
    for: CHILDREN,
  },
  {
    key: "safe_sleep",
    title: "Safe sleep",
    prompt: "Lay the baby down to sleep and explain what you check.",
    lookFor: "On the back, firm flat surface, nothing loose in the cot, not too warm.",
    for: CHILDREN,
  },
  {
    key: "bottle",
    title: "Preparing a bottle",
    prompt: "Prepare a bottle, or talk it through step by step.",
    lookFor: "Clean hands and equipment, follows the instructions on the tin, checks the temperature.",
    for: CHILDREN,
  },
  {
    key: "routine",
    title: "Following a routine",
    prompt: "Here is a child's routine from a family. Walk me through the next hour, including a change they find hard.",
    lookFor: "Follows the plan, warns before changes, stays calm, asks the family when unsure.",
    for: ["special_needs_companion"],
  },
  {
    key: "ward_update",
    title: "Updating the family from hospital",
    prompt: "Give the family a short update after a night on the ward.",
    lookFor: "Factual and kind. Says what staff said, doesn't guess or give medical opinions.",
    for: ["appointment_accompaniment"],
  },
]

export const RED_FLAGS = [
  { key: "medical_tasks", label: "Willing to do medical tasks (injections, dressings, medicines on their own)" },
  { key: "unsafe_handling", label: "Handled a person or baby unsafely" },
  { key: "story_mismatch", label: "Story doesn't match the application or references" },
  { key: "dishonest_documents", label: "Dishonest about certificates or ID" },
  { key: "disrespect", label: "Disrespectful about the people they would care for" },
  { key: "side_deals", label: "Would take side arrangements with families" },
] as const

export const INTERVIEW_SCORES = [
  { value: 1, label: "Concerning" },
  { value: 2, label: "Acceptable" },
  { value: 3, label: "Strong" },
] as const
export const PRACTICAL_SCORES = [
  { value: 1, label: "Fail" },
  { value: 2, label: "Needs coaching" },
  { value: 3, label: "Pass" },
] as const

const applies = (item: SheetItem, services: readonly string[]) => item.for === "all" || item.for.some((s) => services.includes(s))

/** The sheet for an applicant who applied for these services (service codes). */
export function sheetFor(kind: AssessmentKind, services: readonly string[]): SheetItem[] {
  return (kind === "interview" ? INTERVIEW_QUESTIONS : PRACTICAL_STATIONS).filter((i) => applies(i, services))
}

export const sheetSchema = z.object({
  version: z.literal(SHEET_VERSION),
  kind: z.enum(["interview", "practical"]),
  /** The services the sheet was built for. */
  services: z.array(z.string().max(60)).max(20),
  items: z.record(z.string().max(40), z.object({ score: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(), evidence: z.string().trim().max(500) })),
  redFlags: z.array(z.enum(RED_FLAGS.map((f) => f.key) as [string, ...string[]])).max(RED_FLAGS.length),
})
export type Sheet = z.infer<typeof sheetSchema>

export type Evaluation = {
  /** What the sheet supports: pass, fail, or not finished yet. */
  outcome: "pass" | "fail" | "incomplete"
  /** Plain reasons, for the reviewer and the saved note. */
  reasons: string[]
  scored: number
  total: number
  /** Practical only: services whose own tasks were failed, so they shouldn't be approved. */
  servicesAtRisk: string[]
}

/**
 * The rules the team agreed: every item scored; any red flag fails; an interview answer scored
 * "concerning" fails; a practical task scored "fail" fails. "Needs coaching" still passes, with a note.
 */
export function evaluate(sheet: Sheet): Evaluation {
  const items = sheetFor(sheet.kind, sheet.services)
  const scored = items.filter((i) => sheet.items[i.key]?.score != null)
  const low = scored.filter((i) => sheet.items[i.key]!.score === 1)
  const coaching = sheet.kind === "practical" ? scored.filter((i) => sheet.items[i.key]!.score === 2) : []
  const reasons: string[] = []
  for (const f of RED_FLAGS) if (sheet.redFlags.includes(f.key)) reasons.push(`Red flag: ${f.label}`)
  for (const i of low) reasons.push(`${i.title}: ${sheet.kind === "interview" ? "concerning" : "failed"}`)
  const servicesAtRisk =
    sheet.kind === "practical" ? [...new Set(low.flatMap((i) => (i.for === "all" ? [] : i.for.filter((s) => sheet.services.includes(s)))))] : []
  let outcome: Evaluation["outcome"]
  if (reasons.length) outcome = "fail"
  else if (scored.length < items.length) outcome = "incomplete"
  else outcome = "pass"
  if (outcome === "pass") for (const i of coaching) reasons.push(`${i.title}: needs coaching`)
  // A failed service-only task on its own doesn't fail the whole assessment: the reviewer can
  // approve the other services instead.
  if (outcome === "fail" && sheet.kind === "practical" && !sheet.redFlags.length && low.every((i) => i.for !== "all")) {
    outcome = scored.length < items.length ? "incomplete" : "pass"
  }
  return { outcome, reasons, scored: scored.length, total: items.length, servicesAtRisk }
}

/** A one-paragraph summary saved as the check's note, so the history reads without opening the sheet. */
export function summarise(sheet: Sheet, e: Evaluation): string {
  const scale = sheet.kind === "interview" ? INTERVIEW_SCORES : PRACTICAL_SCORES
  const counts = scale.map((s) => `${Object.values(sheet.items).filter((x) => x.score === s.value).length} ${s.label.toLowerCase()}`).join(", ")
  return [`Scored ${e.scored} of ${e.total}: ${counts}.`, ...e.reasons].join(" ").slice(0, 1000)
}
