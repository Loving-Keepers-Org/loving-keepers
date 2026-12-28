// What each service includes, for the services page. Names, descriptions and prices come from the
// services table; this file only adds the detail families ask about. Keyed by service code.
// Copy rule: these are non-clinical services. Never describe them as nursing or medical care.

export type ServiceDetail = { goodFor: string; includes: string[]; notIncluded: string[] }

export const SERVICE_DETAIL: Record<string, ServiceDetail> = {
  companionship: {
    goodFor: "An older parent or relative who lives alone, or who needs company and a hand during the day.",
    includes: [
      "Company and conversation",
      "Help moving around the home and getting ready for the day",
      "Preparing simple meals and drinks",
      "Light tidying of the rooms they use",
      "Reminding them of their routine, as you set it out",
    ],
    notIncluded: ["Giving medicines or injections", "Wound care or any other nursing task", "Heavy cleaning"],
  },
  appointment_accompaniment: {
    goodFor: "A relative going to a hospital, clinic or other appointment who shouldn't go alone.",
    includes: [
      "Going with them to the appointment and back",
      "Waiting with them and helping them find their way",
      "Passing on what they were told to the family, if your relative agrees",
    ],
    notIncluded: [
      "Giving medicines or treatment, or any task for hospital staff",
      "Making medical decisions",
      "Travel during the care, which is agreed with you in advance and paid by you",
    ],
  },
  personal_care: {
    goodFor: "Someone who needs help with personal routines and everyday activities to manage daily life.",
    includes: [
      "Help with bathing, personal hygiene, dressing and grooming",
      "Toileting support, where the caregiver is trained and it suits the arrangement",
      "Help with meals and everyday routines",
      "Help moving around, within the caregiver's training",
      "Company and keeping their personal space clean and comfortable",
    ],
    notIncluded: ["Medical or clinical procedures", "Giving medicines or injections", "Wound care or any other nursing task"],
  },
  childcare: {
    goodFor: "Babies and children at home, for a few hours, a day or regular weekdays.",
    includes: ["Feeding, naps and play", "School runs and homework help", "Bath and bedtime routines", "Tidying up after the children"],
    notIncluded: ["Household cleaning beyond the children's things", "Driving your car unless agreed in advance"],
  },
  postpartum: {
    goodFor: "A new mother in the weeks after the birth, so she can rest and recover.",
    includes: [
      "Caring for the baby while the mother rests",
      "Preparing meals for the mother",
      "Laundry and tidying for the baby and mother",
      "Help with bathing and settling the baby",
    ],
    notIncluded: ["Midwife or nursing care", "Medical advice about feeding or recovery"],
  },
  special_needs_companion: {
    goodFor: "A child or adult with extra needs, cared for the way their family has written down.",
    includes: [
      "Following the Special Needs Support Passport you fill in",
      "Keeping to their routines, communication and calming plans",
      "Activities, meals and personal routines as the passport describes",
    ],
    notIncluded: ["Therapy or clinical treatment", "Giving medicines or injections"],
  },
  domestic_help: {
    goodFor: "A household that needs regular help with cleaning, laundry and meals.",
    includes: ["Cleaning and tidying", "Laundry and ironing", "Preparing meals", "Help with everyday errands at home"],
    notIncluded: ["Childcare or caring for a person (book those services instead)", "Deep cleaning with special equipment"],
  },
}

/** Services grouped by who the care is for, which is how families choose. */
export const SERVICE_GROUPS: { title: string; codes: string[] }[] = [
  { title: "For older parents and relatives", codes: ["companionship", "personal_care", "appointment_accompaniment"] },
  { title: "For children and new mothers", codes: ["childcare", "postpartum", "special_needs_companion"] },
  { title: "Around the home", codes: ["domestic_help"] },
]

export const EXAMPLE_SERVICE = "childcare"
