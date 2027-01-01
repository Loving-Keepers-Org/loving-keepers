import { describe, expect, it } from "vitest"
import { waitlistSchema } from "./waitlist"

const base = {
  fullName: "Ngozi Obi",
  phone: "08031234567",
  whatsapp: true,
  email: "",
  state: "Oyo",
  area: "Ibadan North",
  services: ["companionship"],
  experience: "3_5",
  availability: ["weekdays"],
  caregiverCertificate: "has",
  blsCertificate: "willing",
  policeCertificate: "no",
  note: "",
  consent: true,
}

describe("waitlistSchema", () => {
  it("takes an answer for each certificate", () => {
    expect(waitlistSchema.safeParse(base).success).toBe(true)
  })
  it("asks for every certificate answer", () => {
    const r = waitlistSchema.safeParse({ ...base, caregiverCertificate: undefined, policeCertificate: "maybe" })
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["caregiverCertificate", "policeCertificate"])
  })
  it("takes only one of the state's local government areas", () => {
    expect(waitlistSchema.safeParse({ ...base, area: "Bodija" }).error?.issues[0]?.path).toEqual(["area"])
    expect(waitlistSchema.safeParse({ ...base, state: "Lagos", area: "Ibadan North" }).success).toBe(false)
    expect(waitlistSchema.safeParse({ ...base, state: "Lagos", area: "Surulere" }).success).toBe(true)
  })
})
