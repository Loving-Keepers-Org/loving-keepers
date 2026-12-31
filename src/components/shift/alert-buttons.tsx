"use client"

import { useState, useTransition } from "react"
import { Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, FormMessage } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { caregiverAlert } from "@/app/caregiver/shift-actions"
import { familyAlert } from "@/app/family/actions"
import type { AlertResult } from "@/lib/notify/shift"
import { IncidentForm } from "./incident-form"
import { getPosition } from "./location"

const callLink =
  "inline-flex min-h-11 items-center gap-2 rounded-md border border-foreground px-4 font-bold hover:bg-mist focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"

function CallLinks({ numbers }: { numbers: { label: string; phone: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-3">
      {numbers.map((n) => (
        <li key={n.label}>
          <a href={`tel:${n.phone}`} className={callLink}>
            <Phone aria-hidden className="size-5" />
            {n.label}
          </a>
        </li>
      ))}
    </ul>
  )
}

/**
 * Incident and emergency buttons for one booking. The emergency button asks once, then sends at once:
 * coordinators (email and SMS) and the recipient's emergency contact (SMS). The result says who was
 * reached, with call buttons for anyone who was not.
 */
export function AlertButtons({
  bookingId,
  side,
  emergencyNumber,
  coordinatorPhone,
  emergencyContact,
  visitId = null,
  recipientFirstName = "",
  incidentOnly = false,
}: {
  bookingId: string
  side: "caregiver" | "family"
  emergencyNumber: string
  coordinatorPhone: string | null
  emergencyContact?: { name: string; phone: string } | null
  /** Caregivers file a structured incident report, tied to this visit when there is one. */
  visitId?: string | null
  recipientFirstName?: string
  /** After the visit: only the incident report, no emergency button. */
  incidentOnly?: boolean
}) {
  const [mode, setMode] = useState<"idle" | "incident" | "emergency">("idle")
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [result, setResult] = useState<AlertResult | null>(null)
  const [pending, start] = useTransition()

  function send(kind: "incident" | "emergency") {
    start(async () => {
      setError(null)
      setFieldError(null)
      const pos = side === "caregiver" ? await getPosition() : null
      const res =
        side === "caregiver"
          ? await caregiverAlert(bookingId, kind, text, pos?.lat ?? null, pos?.lng ?? null)
          : await familyAlert(bookingId, kind, text)
      if ("result" in res) {
        setResult(res.result)
        setMode("idle")
        setText("")
      } else {
        setFieldError(res.fieldErrors?.description ?? null)
        if (res.message) setError(res.message)
      }
    })
  }

  const numbers = [
    { label: `Call ${emergencyNumber}`, phone: emergencyNumber },
    ...(coordinatorPhone ? [{ label: "Call the coordinator", phone: coordinatorPhone }] : []),
    ...(emergencyContact ? [{ label: `Call ${emergencyContact.name}`, phone: emergencyContact.phone }] : []),
  ]

  if (result) {
    const reachedStaff = result.deliveries.some((d) => d.who === "coordinator" && d.ok)
    const contact = result.deliveries.find((d) => d.who.startsWith("emergency contact"))
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="text-lg font-bold">Your alert is recorded.</p>
        <ul className="flex flex-col gap-1">
          <li>{reachedStaff ? "Coordinators have been sent a message." : "We could not message a coordinator. Please call them now."}</li>
          {contact && (
            <li>
              {contact.ok
                ? `${result.emergencyContact?.name ?? "The emergency contact"} has been sent a text.`
                : `We could not text ${result.emergencyContact?.name ?? "the emergency contact"}. Please call them.`}
            </li>
          )}
        </ul>
        <p>If someone is in danger or badly hurt, call {result.emergencyNumber} first.</p>
        <CallLinks numbers={numbers} />
        <Button type="button" variant="ghost" className="self-start" onClick={() => setResult(null)}>
          Close
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {mode === "idle" && (
        <div className="flex flex-wrap gap-3">
          {!incidentOnly && (
            <Button
              type="button"
              variant="outline"
              className="border-destructive text-destructive hover:bg-mist"
              onClick={() => setMode("emergency")}
            >
              Emergency
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setMode("incident")}>
            {side === "caregiver" ? "Report an incident" : "Report a problem"}
          </Button>
        </div>
      )}

      {mode === "emergency" && (
        <div className="flex flex-col gap-4" role="group" aria-labelledby={`emergency-q-${bookingId}`}>
          <p id={`emergency-q-${bookingId}`} className="font-bold">
            Send an emergency alert to the coordinators{emergencyContact || side === "caregiver" ? " and the emergency contact" : ""}? If someone is in danger or badly hurt, call{" "}
            {emergencyNumber} first.
          </p>
          <CallLinks numbers={[{ label: `Call ${emergencyNumber}`, phone: emergencyNumber }]} />
          <Field id={`emergency-text-${bookingId}`} label="What is happening (optional)">
            {(a) => <Textarea {...a} rows={2} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="button" loading={pending} className="bg-destructive hover:bg-destructive" onClick={() => send("emergency")}>
              Send emergency alert
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setMode("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {mode === "incident" && side === "caregiver" && (
        <IncidentForm
          bookingId={bookingId}
          visitId={visitId}
          recipientFirstName={recipientFirstName || "them"}
          onFiled={(r) => {
            setResult(r)
            setMode("idle")
          }}
          onCancel={() => setMode("idle")}
        />
      )}

      {mode === "incident" && side === "family" && (
        <div className="flex flex-col gap-4">
          <Field
            id={`incident-text-${bookingId}`}
            label="What happened?"
            hint="For example: a fall with no injury, something broken, a disagreement. A coordinator reads it and calls you."
            error={fieldError ?? undefined}
          >
            {(a) => <Textarea {...a} rows={4} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" loading={pending} onClick={() => send("incident")}>
              Send to the coordinator
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setMode("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
