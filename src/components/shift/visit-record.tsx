import { lagosDateTime } from "@/lib/dates"
import {
  INCIDENT_CATEGORY_LABEL,
  INCIDENT_TOLD_LABEL,
  DRINKING_LABEL,
  EATING_LABEL,
  MEDICINE_LABEL,
  MOOD_LABEL,
  VISIT_TASK_LABEL,
  visitLogFlags,
  type IncidentCategory,
  type IncidentTold,
  type Intake,
  type Medicine,
  type Mood,
  type VisitTask,
} from "@/lib/validation/visit-log"

// Read-only views of a visit log and an incident report, for the family and admins.

export type VisitLogRow = {
  visit_id: string
  tasks: string[]
  ate: string
  drank: string
  mood: string
  medicine: string
  changed: boolean
  change_details: string
  summary: string
  follow_up: string
  had_incident: boolean
}

export type IncidentReportRow = {
  issue_id: string
  visit_id: string | null
  category: string
  occurred_at: string
  location: string
  what_happened: string
  injured: boolean
  injury_details: string
  action_taken: string
  told: string[]
  witnesses: string
  created_at: string
}

const label = <T extends string>(map: Record<T, string>, v: string) => map[v as T] ?? v

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-bold">{term}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </>
  )
}

export function VisitLogView({ log, recipientFirstName, showFlags = false }: { log: VisitLogRow; recipientFirstName: string; showFlags?: boolean }) {
  const flags = showFlags ? visitLogFlags(log) : []
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-lg bg-mist p-4">
      {flags.length > 0 && (
        <p className="font-bold text-destructive">Needs a look: {flags.join("; ")}.</p>
      )}
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
        <Row term="Did">{log.tasks.map((t) => label(VISIT_TASK_LABEL, t as VisitTask)).join(", ")}</Row>
        <Row term="Ate">{label(EATING_LABEL, log.ate as Intake)}</Row>
        <Row term="Drank">{label(DRINKING_LABEL, log.drank as Intake)}</Row>
        <Row term={`How ${recipientFirstName} seemed`}>{label(MOOD_LABEL, log.mood as Mood)}</Row>
        <Row term="Medicines">{label(MEDICINE_LABEL, log.medicine as Medicine)}</Row>
        <Row term="Different from usual">{log.changed ? log.change_details : "Nothing"}</Row>
        <Row term="What happened">{log.summary}</Row>
        {log.follow_up && <Row term="To follow up">{log.follow_up}</Row>}
        {log.had_incident && <Row term="Incident">An incident report was filed for this visit.</Row>}
      </dl>
    </div>
  )
}

export function IncidentReportView({ report }: { report: IncidentReportRow }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
      <Row term="What">{label(INCIDENT_CATEGORY_LABEL, report.category as IncidentCategory)}</Row>
      <Row term="When">
        {lagosDateTime(report.occurred_at)}, {report.location}
      </Row>
      <Row term="What happened">{report.what_happened}</Row>
      <Row term="Anyone hurt">{report.injured ? report.injury_details : "No"}</Row>
      <Row term="What the caregiver did">{report.action_taken}</Row>
      <Row term="Told">{report.told.length ? report.told.map((t) => label(INCIDENT_TOLD_LABEL, t as IncidentTold)).join(", ") : "Nobody else at the time"}</Row>
      {report.witnesses && <Row term="Others there">{report.witnesses}</Row>}
      <Row term="Reported">{lagosDateTime(report.created_at)}</Row>
    </dl>
  )
}
