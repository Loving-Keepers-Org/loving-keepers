import { redirect } from "next/navigation"
import { getMissing } from "@/lib/caregiver/data"
import { STEPS, stepHref, stepIsDone } from "@/lib/caregiver/steps"

// Opens the first unfinished step, so caregivers carry on where they left off.
export default async function ApplicationStart() {
  const missing = await getMissing()
  const step = STEPS.find((s) => s.slug !== "review" && !stepIsDone(s.slug, missing)) ?? STEPS[STEPS.length - 1]
  redirect(stepHref(step.slug))
}
