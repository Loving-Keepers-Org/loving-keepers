// What each service is and includes, from the website handover document. Names and prices come from
// the services and packages tables; this file adds the words. Keyed by service code.
// Copy rule: these are non-clinical services. Never describe them as nursing or medical care.

export type ServiceDetail = {
  /** One or two sentences for service cards. */
  summary: string
  /** The opening paragraph on the services page. */
  intro: string
  /** "Possible support includes". */
  includes: string[]
  notIncluded: string[]
  /** Shown under the list: how the request is reviewed, or a limit to be clear about. */
  note?: string
}

export const SERVICE_DETAIL: Record<string, ServiceDetail> = {
  companionship: {
    summary: "Thoughtful support for older adults who need help with everyday activities, company and a comfortable routine.",
    intro:
      "Practical help and company for older adults who need a hand with daily routines, or who would simply rather have someone around.",
    includes: [
      "Companionship and conversation",
      "Help with everyday routines",
      "Preparing or serving meals",
      "Reminders for agreed daily activities",
      "Help moving safely around the home, where appropriate",
      "Going with them on agreed walks or appointments",
      "Light household help linked to their daily needs",
      "Company and support when family members are away",
    ],
    notIncluded: ["Giving medicines or injections", "Wound care or any other nursing task", "Heavy or general house cleaning"],
    note: "The level of help depends on the person's needs and the caregiver's training and experience.",
  },
  // Paused in December 2026 (the service is switched off in the database). Kept so it can be offered
  // again from admin settings; it only shows while the service is active.
  dementia_care: {
    summary: "Patient, familiar support for people living with dementia or memory loss, from caregivers trained in dementia awareness.",
    intro:
      "For people living with dementia or memory loss who are safest and happiest at home. Our caregivers keep days calm and familiar, and give families time to rest.",
    includes: [
      "Companionship, conversation and reassurance",
      "Keeping to familiar daily routines",
      "Gentle reminders for meals, drinks and agreed daily activities",
      "Prompting to take medication at the agreed times, without giving it",
      "Watching for wandering and keeping the home safe",
      "Help with meals, dressing and personal care, where agreed",
      "Activities that suit them, such as music, photos and short walks",
      "Updates to the family on how the day went",
      "Night-time supervision: a caregiver awake through the night to settle and reassure them, help them to the toilet safely and keep them from wandering",
    ],
    notIncluded: [
      "Diagnosis, assessment or treatment of dementia",
      "Giving medicines or injections",
      "Restraining the person or locking them in",
      "Nursing or any other clinical task",
    ],
    note: "Every dementia care request is reviewed first, and only caregivers trained in dementia awareness are matched. When the person cannot agree to care themselves, someone with authority to decide for them must. Night-time supervision is arranged separately, with a caregiver who works only the night and stays awake: tell us what you need and we will send you a quote.",
  },
  personal_care: {
    summary: "Help with personal routines and daily activities for people who need extra support to manage everyday life.",
    intro: "For people who need extra help with personal routines and everyday activities.",
    includes: [
      "Help with bathing and personal hygiene",
      "Help with dressing and grooming",
      "Toileting support, where the caregiver is trained and the arrangement suits",
      "Help with meals and everyday routines",
      "Mobility support within the caregiver's training and agreed duties",
      "Company and general daily support",
      "Keeping their personal space clean and comfortable",
    ],
    notIncluded: ["Medical or clinical procedures", "Giving medicines or injections", "Wound care or any other nursing task"],
    note: "We review personal care requests carefully, so the caregiver has the right experience and skills.",
  },
  childcare: {
    summary: "Dependable childcare from caregivers with relevant childcare experience and suitable training.",
    intro: "Caregivers with relevant childcare experience and suitable training, for the hours you agree.",
    includes: [
      "Looking after children during agreed hours",
      "Preparing and serving children's meals",
      "Feeding and everyday routines",
      "Bathing and dressing, where appropriate",
      "Age-appropriate play and activities",
      "Keeping to the children's daily schedule",
      "Keeping the children's spaces tidy",
      "Updates to parents about the child's day",
    ],
    notIncluded: ["General house cleaning", "Medical care or medical advice"],
    note: "We consider the children's ages, how many there are, any specific needs and the duties you need before choosing a caregiver.",
  },
  postpartum: {
    summary: "Practical, non-medical support for mothers and families in the early weeks with a newborn.",
    intro:
      "The early weeks with a newborn can be demanding. This is practical, non-medical help for mothers and families. It is not midwifery or clinical newborn care.",
    includes: [
      "Helping with the baby's everyday routine",
      "Bathing and dressing the baby, where appropriately trained",
      "Preparing baby items and keeping the baby's area organised",
      "Supporting feeding routines as the parent directs",
      "Basic baby-related household tasks",
      "Practical support for the mother",
      "Everyday organisation in the early weeks after the birth",
    ],
    notIncluded: ["Midwife or nursing care", "Clinical newborn care or medical procedures", "Medical advice about feeding or recovery"],
    note: "This does not replace a midwife, nurse or other qualified medical professional.",
  },
  special_needs_companion: {
    summary: "Everyday care and support for people with additional needs, matched to their requirements and the caregiver's training and experience.",
    intro:
      "People with additional needs may need a more considered approach. We look for caregivers whose verified training, experience and competence fit the person's specific needs.",
    includes: [
      "Company and everyday support",
      "Help with agreed daily routines",
      "Support with communication, the way the person prefers",
      "Personal care, where appropriately trained",
      "Mobility and everyday activities, where suitable",
      "Keeping familiar routines",
      "Respecting sensory or behavioural preferences, within the caregiver's competence",
      "Agreed updates to the family about the care",
    ],
    notIncluded: [
      "Occupational therapy, physiotherapy or speech therapy",
      "Behavioural or ABA therapy",
      "Clinical feeding support or seizure management",
      "Any other specialist medical intervention",
    ],
    note:
      "Every special-needs request is reviewed on its own. We will not assign a caregiver to a case that needs clinical or therapy qualifications they do not have.",
  },
  domestic_help: {
    summary: "Practical help with everyday household and living activities for someone who needs extra assistance.",
    intro: "Practical help for people who need extra assistance keeping their home and daily routine running.",
    includes: [
      "Preparing simple meals",
      "Light household tasks linked to their daily needs",
      "Laundry and basic organisation",
      "Shopping or errands, where agreed",
      "Keeping the rooms they use tidy",
      "General practical help around the home",
    ],
    notIncluded: ["General cleaning or commercial housekeeping", "Childcare or personal care (book those services instead)"],
    note: "Requests should relate to the daily living support the person needs.",
  },
  appointment_accompaniment: {
    summary: "Non-clinical companionship for appointments and hospital stays, on day and night shifts.",
    intro:
      "When work, distance or other responsibilities keep you away, we can arrange a suitable caregiver for appointments, hospital visits, or bedside day and night shifts.",
    includes: [
      "Going with them to an agreed hospital or medical appointment, and back",
      "Company while they wait and during the visit",
      "Help with non-clinical practical arrangements",
      "Sitting with a patient in hospital, with conversation and company",
      "Simple comfort needs, where hospital rules and the caregiver's competence allow",
      "Alerting hospital staff if the patient seems to need medical attention",
      "Agreed updates to authorised family contacts",
    ],
    notIncluded: [
      "Replacing hospital staff, giving medication or treatment, or carrying out procedures",
      "Monitoring clinical conditions or making medical decisions",
      "One caregiver working 24 hours: round-the-clock cover is two caregivers on separate 12-hour shifts",
    ],
    note: "Hospital staff remain responsible for clinical care and medical decisions. Every arrangement follows the hospital's rules.",
  },
}

/** Services grouped by who the care is for, which is how families choose. */
export const SERVICE_GROUPS: { title: string; codes: string[] }[] = [
  { title: "For older parents and relatives", codes: ["companionship", "dementia_care", "personal_care", "appointment_accompaniment"] },
  { title: "For children and new mothers", codes: ["childcare", "postpartum", "special_needs_companion"] },
  { title: "Around the home", codes: ["domestic_help"] },
]

/** The hospital support service, featured on its own on the home and services pages. */
export const HOSPITAL_SERVICE = "appointment_accompaniment"
