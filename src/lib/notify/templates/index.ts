// Every queued message Loving Keepers sends, by template name. The database queues rows with these
// names (supabase/migrations/20261224000001_notifications.sql); this is the only place their words live.
// Alerts for incidents and emergencies are sent at once from ./alerts.
import { caregiverTemplates } from "./caregiver"
import { familyTemplates } from "./family"
import { Payload, type Rendered } from "./format"
import { sharedTemplates } from "./shared"
import { staffTemplates } from "./staff"

export const TEMPLATES = {
  ...caregiverTemplates,
  ...familyTemplates,
  ...sharedTemplates,
  ...staffTemplates,
} satisfies Record<string, (p: Payload) => Rendered>

export type TemplateName = keyof typeof TEMPLATES

export function render(template: string, payload: unknown): Rendered | null {
  const fn = (TEMPLATES as Record<string, (p: Payload) => Rendered>)[template]
  if (!fn) return null
  return fn(new Payload(payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {}))
}

export { templates as alertTemplates, type AlertContext } from "./alerts"
export type { Rendered } from "./format"
