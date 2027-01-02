import { z } from "zod"
import { serviceParts } from "@/lib/care-packages"

// The visit log a caregiver fills in at check-out, and the incident report for anything that went wrong.
// The database checks the same codes (migration 20261231000015); keep both lists in step.

type Choice<T extends string> = readonly (readonly [T, string])[]

const ALL = ["companionship", "personal_care", "special_needs_companion", "domestic_help", "appointment_accompaniment", "childcare", "postpartum"] as const
const ADULT = ["companionship", "personal_care", "special_needs_companion", "appointment_accompaniment"] as const
const CHILD = ["childcare", "postpartum"] as const

/** Tasks a caregiver can tick, and the services each one is offered for. */
export const VISIT_TASKS = [
  { code: "washing", label: "Washing, bathing or personal hygiene", services: [...ADULT, ...CHILD] },
  { code: "dressing", label: "Dressing and grooming", services: [...ADULT, ...CHILD] },
  { code: "toileting", label: "Toileting or continence care", services: ADULT },
  { code: "nappies", label: "Nappy changes", services: CHILD },
  { code: "meals", label: "Prepared meals or snacks", services: ALL },
  { code: "feeding", label: "Helped with eating or feeding", services: [...ADULT, ...CHILD] },
  { code: "drinks", label: "Offered drinks through the visit", services: [...ADULT, ...CHILD] },
  { code: "medicine_reminder", label: "Reminded them to take their medicines", services: ADULT },
  { code: "mobility", label: "Helped them move, walk or exercise", services: ADULT },
  { code: "repositioning", label: "Helped them change position in bed or chair", services: ADULT },
  { code: "company", label: "Company and conversation", services: ADULT },
  { code: "activities", label: "Activities, games or outings", services: ALL },
  { code: "play", label: "Play and learning", services: CHILD },
  { code: "homework", label: "Homework or reading", services: ["childcare"] },
  { code: "school_run", label: "School drop-off or pick-up", services: ["childcare"] },
  { code: "sleep", label: "Naps or bedtime routine", services: [...ADULT, ...CHILD] },
  { code: "baby_care", label: "Baby care: bathing, settling, winding", services: ["postpartum"] },
  { code: "mother_support", label: "Support for the mother: rest, meals, organising", services: ["postpartum"] },
  { code: "tidying", label: "Tidied their room or space", services: ALL },
  { code: "laundry", label: "Laundry", services: ALL },
  { code: "errands", label: "Shopping or errands", services: ALL },
  { code: "appointment", label: "Went with them to an appointment", services: ALL },
] as const

export type VisitTask = (typeof VISIT_TASKS)[number]["code"]
export const VISIT_TASK_CODES = VISIT_TASKS.map((t) => t.code) as [VisitTask, ...VisitTask[]]
export const VISIT_TASK_LABEL = Object.fromEntries(VISIT_TASKS.map((t) => [t.code, t.label])) as Record<VisitTask, string>

/** The tasks offered for a service; every task if the service is unknown. */
export function tasksForService(serviceCode: string | null | undefined) {
  // A care package offers the tasks of every service it includes.
  const parts = serviceParts(serviceCode)
  const list = VISIT_TASKS.filter((t) => parts.some((p) => (t.services as readonly string[]).includes(p)))
  return list.length ? list : [...VISIT_TASKS]
}

export const EATING = [
  ["good", "Ate well"],
  ["fair", "Ate about half"],
  ["poor", "Ate very little"],
  ["none", "Ate nothing"],
  ["not_applicable", "Not part of this visit"],
] as const satisfies Choice<string>
export const DRINKING = [
  ["good", "Drank well"],
  ["fair", "Drank about half"],
  ["poor", "Drank very little"],
  ["none", "Drank nothing"],
  ["not_applicable", "Not part of this visit"],
] as const satisfies Choice<string>
/** The stored codes are the same for eating and drinking; only the wording differs. */
export const INTAKE = EATING
export type Intake = (typeof INTAKE)[number][0]

export const MOOD = [
  ["good", "Happy and settled"],
  ["okay", "Okay"],
  ["low", "Low or quiet"],
  ["upset", "Anxious, upset or agitated"],
  ["unwell", "Seemed unwell"],
] as const satisfies Choice<string>
export type Mood = (typeof MOOD)[number][0]

export const MEDICINE = [
  ["taken", "Reminded, and they took them"],
  ["refused", "Reminded, but they did not take them"],
  ["not_due", "No medicines were due"],
  ["not_applicable", "Not part of my duties"],
] as const satisfies Choice<string>
export type Medicine = (typeof MEDICINE)[number][0]

const codes = <T extends string>(list: Choice<T>) => list.map(([c]) => c) as [T, ...T[]]
const labels = <T extends string>(list: Choice<T>) => Object.fromEntries(list) as Record<T, string>
export const EATING_LABEL = labels(EATING)
export const DRINKING_LABEL = labels(DRINKING)
export const MOOD_LABEL = labels(MOOD)
export const MEDICINE_LABEL = labels(MEDICINE)

export const SUMMARY_MIN = 30

export const visitLogSchema = z
  .object({
    tasks: z.array(z.enum(VISIT_TASK_CODES)).min(1, "Tick at least one thing you did").max(VISIT_TASKS.length),
    ate: z.enum(codes(INTAKE), { error: "Choose how much they ate" }),
    drank: z.enum(codes(INTAKE), { error: "Choose how much they drank" }),
    mood: z.enum(codes(MOOD), { error: "Choose how they seemed" }),
    medicine: z.enum(codes(MEDICINE), { error: "Choose an answer about medicines" }),
    changed: z.boolean({ error: "Say whether anything was different from usual" }),
    changeDetails: z.string().trim().max(2000),
    summary: z
      .string()
      .trim()
      .min(SUMMARY_MIN, `Write at least ${SUMMARY_MIN} characters about the visit`)
      .max(4000),
    followUp: z.string().trim().max(1000),
    hadIncident: z.boolean({ error: "Say whether anything went wrong" }),
  })
  .superRefine((v, ctx) => {
    if (v.changed && v.changeDetails.length < 10) ctx.addIssue({ code: "custom", path: ["changeDetails"], message: "Say what was different" })
  })
export type VisitLogInput = z.infer<typeof visitLogSchema>

/** Why our team should look at this visit log; empty when nothing stands out. */
export function visitLogFlags(log: { ate: string; drank: string; mood: string; medicine: string; changed: boolean; had_incident?: boolean }) {
  const flags: string[] = []
  if (log.had_incident) flags.push("An incident was reported")
  if (log.mood === "unwell") flags.push("Seemed unwell")
  if (log.mood === "upset") flags.push("Anxious, upset or agitated")
  if (log.ate === "poor" || log.ate === "none") flags.push("Ate very little")
  if (log.drank === "poor" || log.drank === "none") flags.push("Drank very little")
  if (log.medicine === "refused") flags.push("Did not take medicines")
  if (log.changed) flags.push("Something was different from usual")
  return flags
}

// ---------------------------------------------------------------------------
// Incident reports
// ---------------------------------------------------------------------------
export const INCIDENT_CATEGORY = [
  ["fall", "A fall, or a near fall"],
  ["injury", "An injury, cut, bruise or burn"],
  ["illness", "Became ill or needed medical help"],
  ["medicine", "A problem with medicines"],
  ["behaviour", "Aggressive or distressed behaviour"],
  ["safeguarding", "A concern about abuse, neglect or their safety"],
  ["missing", "They went missing or wandered off"],
  ["property", "Something broken, lost or missing"],
  ["caregiver_safety", "I felt unsafe or was hurt"],
  ["near_miss", "A near miss: nobody was hurt, but it could have been serious"],
  ["other", "Something else"],
] as const satisfies Choice<string>
export type IncidentCategory = (typeof INCIDENT_CATEGORY)[number][0]
export const INCIDENT_CATEGORY_LABEL = labels(INCIDENT_CATEGORY)

export const INCIDENT_SEVERITY = [
  ["low", "Minor", "Nobody was hurt and nothing is urgent."],
  ["medium", "Needs attention soon", "Our team should follow up today."],
  ["high", "Serious", "Someone was hurt, or someone is at risk."],
] as const
export type IncidentSeverity = (typeof INCIDENT_SEVERITY)[number][0]

export const INCIDENT_TOLD = [
  ["family", "The family or emergency contact"],
  ["emergency_services", "Emergency services (112, ambulance, police)"],
  ["doctor", "A doctor, nurse or hospital"],
  ["coordinator", "Our team, by phone"],
] as const satisfies Choice<string>
export type IncidentTold = (typeof INCIDENT_TOLD)[number][0]
export const INCIDENT_TOLD_LABEL = labels(INCIDENT_TOLD)

/** Categories the database always treats as serious. */
export const SERIOUS_CATEGORIES: readonly IncidentCategory[] = ["safeguarding", "missing"]

export const incidentSchema = z
  .object({
    category: z.enum(codes(INCIDENT_CATEGORY), { error: "Choose what kind of incident it was" }),
    occurredAt: z.iso.datetime({ offset: true, error: "Say when it happened" }),
    where: z.string().trim().min(2, "Say where it happened").max(200),
    what: z.string().trim().min(SUMMARY_MIN, `Describe what happened in at least ${SUMMARY_MIN} characters`).max(4000),
    injured: z.boolean({ error: "Say whether anyone was hurt" }),
    injuryDetails: z.string().trim().max(2000),
    action: z.string().trim().min(10, "Say what you did").max(2000),
    told: z.array(z.enum(codes(INCIDENT_TOLD))).max(INCIDENT_TOLD.length),
    witnesses: z.string().trim().max(500),
    severity: z.enum(["low", "medium", "high"], { error: "Choose how serious it is" }),
  })
  .superRefine((v, ctx) => {
    if (v.injured && v.injuryDetails.length < 5) ctx.addIssue({ code: "custom", path: ["injuryDetails"], message: "Say who was hurt and how" })
  })
export type IncidentInput = z.infer<typeof incidentSchema>

/** The severity the database records: injuries and some categories are always at least serious. */
export function incidentSeverity(v: { severity: IncidentSeverity; injured: boolean; category: IncidentCategory }): IncidentSeverity {
  return v.injured || SERIOUS_CATEGORIES.includes(v.category) ? "high" : v.severity
}
