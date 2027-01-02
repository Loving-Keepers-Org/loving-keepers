// The overview's greeting: short, warm and a little playful. It changes on every visit, and leans
// on what's true right now: the time of day in Lagos, the day of the week, the season, a public
// holiday, or how busy the team is. Pure, so it's easy to test: pass in the moment and a random().

export type GreetingContext = {
  name: string
  now: Date
  urgent: number // work-queue items marked urgent
  open: number // all open work-queue items
  holiday?: string | null // today's public holiday, from public.public_holidays
  random?: () => number
}

const lagos = (d: Date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", hourCycle: "h23", weekday: "short", day: "numeric", month: "numeric" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  )
  return { hour: Number(parts.hour), weekday: parts.weekday as string, day: Number(parts.day), month: Number(parts.month) }
}

function timeLines(hour: number, n: string): string[] {
  if (hour < 5) return [`Burning the midnight oil, ${n}?`, `Still up, ${n}? The night shift salutes you.`, `Quiet hours, ${n}. Our night caregivers are out there too.`]
  if (hour < 9) return [`Early start, ${n}. Tea first?`, `Good morning, ${n}. The day is still fresh.`, `Rise and shine, ${n}.`, `Morning, ${n}. First visits are starting across town.`]
  if (hour < 12) return [`Good morning, ${n}.`, `Morning, ${n}. Let's keep families smiling.`, `Hello ${n}, the morning is in full swing.`]
  if (hour < 14) return [`Good afternoon, ${n}. Lunch break soon?`, `Midday check-in, ${n}.`, `Afternoon, ${n}. Halfway there.`]
  if (hour < 17) return [`Good afternoon, ${n}.`, `Afternoon, ${n}. Keep it going.`, `Hello ${n}, the afternoon stretch.`]
  if (hour < 21) return [`Good evening, ${n}.`, `Evening, ${n}. Hope the traffic was kind.`, `Evening, ${n}. Nearly time to log off.`]
  return [`Working late, ${n}? Don't forget to rest.`, `Good evening, ${n}. The night visits are underway.`, `Late one, ${n}. We appreciate you.`]
}

function dayLines(weekday: string, n: string): string[] {
  if (weekday === "Mon") return [`New week, ${n}. Let's make it a good one.`, `Happy Monday, ${n}.`]
  if (weekday === "Fri") return [`Happy Friday, ${n}!`, `It's Friday, ${n}. Strong finish.`]
  if (weekday === "Sat" || weekday === "Sun") return [`Weekend shift, ${n}? Thank you.`, `Happy ${weekday === "Sat" ? "Saturday" : "Sunday"}, ${n}.`]
  return []
}

// Lagos and Abuja seasons: harmattan haze in the dry months, rains from spring, the August break.
function seasonLines(month: number, n: string): string[] {
  if (month === 12 || month <= 2) return [`Harmattan haze outside, clear skies in here, ${n}.`, `Dusty and dry out there, ${n}. Stay hydrated.`, `Harmattan mornings, ${n}. Grab a sweater.`]
  if (month === 3) return [`Hot one today, ${n}. Keep the water close.`, `Peak heat season, ${n}. Stay cool.`]
  if (month === 8) return [`August break, ${n}. Fewer showers, same great care.`]
  if (month >= 4 && month <= 10) return [`Rainy season, ${n}. Umbrellas out, caregivers on time.`, `Hope you beat the rain, ${n}.`, `Rain or shine, ${n}, families are covered.`]
  return [`Dry season's back, ${n}.`, `Cooler evenings ahead, ${n}.`]
}

function dateLines(day: number, month: number, n: string): string[] {
  if (month === 1 && day <= 7) return [`Happy New Year, ${n}!`, `New year, same big heart, ${n}.`]
  if (month === 12 && day >= 24 && day <= 26) return [`Merry Christmas, ${n}!`, `Season's greetings, ${n}. Thank you for working today.`]
  if (month === 12 && day === 31) return [`Last day of the year, ${n}. What a year.`]
  if (month === 2 && day === 14) return [`Happy Valentine's Day, ${n}. Lots of love going round.`]
  if (month === 10 && day === 1) return [`Happy Independence Day, ${n}!`]
  if (month === 5 && day === 27) return [`Happy Children's Day, ${n}!`]
  if (month === 5 && day === 1) return [`Happy Workers' Day, ${n}. You've earned it.`]
  return []
}

function situationLines(urgent: number, open: number, n: string): string[] {
  if (urgent > 0) return [`${urgent} urgent ${urgent === 1 ? "thing needs" : "things need"} you, ${n}. Let's go.`, `Hi ${n}. First, the urgent ${urgent === 1 ? "one" : "ones"} below.`, `${n}, something urgent is waiting. You've got this.`]
  if (open === 0) return [`All clear, ${n}. Enjoy the calm.`, `Nothing waiting, ${n}. Nice.`, `Inbox zero vibes, ${n}.`]
  if (open >= 8) return [`Busy day, ${n}. One at a time.`, `Lots going on, ${n}. Start at the top.`]
  return []
}

export function greeting({ name, now, urgent, open, holiday, random = Math.random }: GreetingContext): string {
  const n = name.trim().split(/\s+/)[0] || "there"
  const { hour, weekday, day, month } = lagos(now)
  const pick = (xs: string[]) => xs[Math.floor(random() * xs.length) % xs.length]

  // Urgent work always wins; a holiday or special date usually does; otherwise mix it up.
  if (urgent > 0) return pick(situationLines(urgent, open, n))
  const special = holiday ? [`Happy ${holiday}, ${n}!`, `${holiday} today, ${n}. Thank you for being here.`] : dateLines(day, month, n)
  if (special.length && random() < 0.7) return pick(special)
  const pools = [timeLines(hour, n), timeLines(hour, n), dayLines(weekday, n), seasonLines(month, n), situationLines(urgent, open, n)].filter((p) => p.length)
  return pick(pools[Math.floor(random() * pools.length) % pools.length])
}
