// Times are stored in UTC and shown in Lagos time.
const dateFmt = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" })
const dateTimeFmt = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })

export const lagosDate = (iso: string) => dateFmt.format(new Date(iso))
export const lagosDateTime = (iso: string) => dateTimeFmt.format(new Date(iso))
