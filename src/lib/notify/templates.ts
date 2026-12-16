// Every message Loving Keepers sends, in one place. Build step 10 adds the rest of the PRD list.
// Messages say what happened and what to do; no hype, no health details in SMS.

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lovingkeepers.com"

export type AlertContext = {
  kind: "incident" | "emergency"
  raisedByRole: "caregiver" | "family"
  raisedByName: string
  recipientFirstName: string
  areaName: string | null
  serviceName: string
  caregiverName: string
  description: string
  bookingId: string
  mapLink: string | null
  coordinatorPhone: string | null
  emergencyNumber: string
}

export const templates = {
  offerNew(input: { caregiverFirstName: string; serviceName: string; areaName: string | null; startText: string; payText: string }) {
    return {
      subject: `New care offer: ${input.serviceName}, ${input.startText}`,
      text: `Hello ${input.caregiverFirstName},\n\nYou have a new offer: ${input.serviceName}${input.areaName ? ` in ${input.areaName}` : ""}, starting ${input.startText}. Your pay: ${input.payText}.\n\nRead the details and accept or decline here:\n${SITE}/caregiver/offers\n\nLoving Keepers`,
      sms: `Loving Keepers: new offer, ${input.serviceName}, ${input.startText}. Pay ${input.payText}. Accept or decline: ${SITE}/caregiver/offers`,
    }
  },

  alertStaff(c: AlertContext) {
    const what = c.kind === "emergency" ? "EMERGENCY" : "Incident"
    return {
      subject: `${what}: ${c.serviceName} for ${c.recipientFirstName}${c.areaName ? `, ${c.areaName}` : ""}`,
      text: `${what} raised by the ${c.raisedByRole} (${c.raisedByName}).\n\nBooking: ${c.serviceName} for ${c.recipientFirstName} with ${c.caregiverName}${c.areaName ? `, ${c.areaName}` : ""}.\n\nWhat they said: ${c.description || "Nothing written. The emergency button was pressed."}${c.mapLink ? `\n\nLocation when raised: ${c.mapLink}` : ""}\n\nOpen the booking: ${SITE}/admin/bookings/${c.bookingId}`,
      sms: `Loving Keepers ${what}: ${c.recipientFirstName}${c.areaName ? `, ${c.areaName}` : ""}, raised by the ${c.raisedByRole}. Call them now. ${SITE}/admin/bookings/${c.bookingId}`,
    }
  },

  alertEmergencyContact(c: AlertContext, contactName: string) {
    const who = c.raisedByRole === "caregiver" ? `${c.caregiverName.split(" ")[0]}, ${c.recipientFirstName}'s caregiver,` : "The family"
    const call = c.coordinatorPhone ? ` Call the coordinator on ${c.coordinatorPhone}.` : ""
    return {
      sms:
        c.kind === "emergency"
          ? `Loving Keepers: ${contactName}, ${who} pressed the emergency button during today's care. A coordinator has been told.${call} If life is at risk call ${c.emergencyNumber}.`
          : `Loving Keepers: ${contactName}, ${who} reported a problem during ${c.recipientFirstName}'s care. A coordinator has been told and will follow up.${call}`,
    }
  },
}
