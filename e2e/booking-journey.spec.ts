import { expect, test } from "@playwright/test"
import { admin, cleanUp, coordinatorClient, journeyReady, makeUser, testSubaccount } from "./helpers"

// The full booking journey from the launch acceptance tests: a family in Lagos books a 5-hour
// companionship visit, a coordinator shortlists a caregiver, the family chooses and pays ₦10,000 plus
// the 3% fee on Paystack's test checkout, the webhook confirms the booking, and the caregiver accepts
// and sees ₦8,000 as earnings. Everything it makes is removed afterwards.
//
// Runs only with a Paystack TEST key and the service role key in .env.local (see README), against the
// local build or E2E_BASE_URL. The site it runs against must use the same Supabase project and Paystack
// test keys, with Paystack's test webhook pointing at that site.

const run = Date.now().toString(36)
const password = `Journey-${run}-pass!`
const people = {
  family: `e2e-family-${run}@example.com`,
  coord: `e2e-coord-${run}@example.com`,
  caregiver: `e2e-carer-${run}@example.com`,
}

test.describe.configure({ mode: "serial" })

test("a family books, pays and the caregiver is paid the right amount", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop", "runs once, on desktop")
  const missing = journeyReady()
  test.skip(!!missing, `Booking journey skipped: ${missing}`)
  test.setTimeout(6 * 60_000)

  const db = admin()
  const made = { userIds: [] as string[], profileIds: [] as string[] }
  try {
    // ---- Set-up: a family, a coordinator and an approved caregiver in Lekki
    const fam = await makeUser(db, people.family, password, { role: "family", full_name: "Journey Family", country: "NG", phone: "+2348030001111" })
    const coord = await makeUser(db, people.coord, password, { role: "family", full_name: "Journey Coordinator" })
    const carer = await makeUser(db, people.caregiver, password, { role: "caregiver", full_name: "Journey Caregiver" })
    made.userIds.push(fam.userId, coord.userId, carer.userId)
    made.profileIds.push(fam.profileId, coord.profileId, carer.profileId)
    await db.from("profiles").update({ role: "coordinator" }).eq("id", coord.profileId)

    const { data: lekki } = await db.from("service_areas").select("id").eq("state", "Lagos").eq("name", "Eti-Osa").single()
    const { data: cg } = await db.from("caregivers").select("id").eq("profile_id", carer.profileId).single()
    const subaccount = await testSubaccount(`Journey Caregiver ${run}`)
    await db
      .from("caregivers")
      .update({
        status: "approved",
        home_area_id: lekki!.id,
        travel_radius_km: 15,
        age_groups: ["adult", "older_adult"],
        years_experience: 4,
        paystack_subaccount_code: subaccount,
        application_submitted_at: new Date().toISOString(),
      })
      .eq("id", cg!.id)
    await db.from("caregiver_services").insert({ caregiver_id: cg!.id, service_code: "companionship", status: "approved" })
    await db.from("availability").insert([0, 1, 2, 3, 4, 5, 6].map((d) => ({ caregiver_id: cg!.id, weekday: d, start_time: "07:00", end_time: "21:00" })))

    // ---- Family: log in, add the person, record consent, request 5 hours
    await page.goto("/log-in")
    await page.getByLabel("Email").fill(people.family)
    await page.getByLabel("Password").fill(password)
    await page.getByRole("button", { name: "Log in" }).click()
    await expect(page).toHaveURL(/\/account/)

    await page.goto("/account/people/new")
    await page.locator("#name").fill("Mama Journey")
    await page.locator("#ageBand").selectOption("older_adult")
    await page.locator("#state").click()
    await page.getByRole("option", { name: "Lagos", exact: true }).click()
    await page.locator("#areaId").click()
    await page.getByRole("option", { name: "Eti-Osa", exact: true }).click()
    await page.locator("#address").fill("4 Admiralty Way, Lekki Phase 1")
    await page.locator("#emergencyContactName").fill("Tunde Journey")
    await page.locator("#emergencyContactPhone").fill("08030002222")
    await page.getByRole("button", { name: "Add this person" }).click()
    await expect(page).toHaveURL(/\/account\/people\/[0-9a-f-]{36}/)
    const recipientId = page.url().match(/people\/([0-9a-f-]{36})/)![1]

    await page.locator('input[name="basis"]').first().check()
    await page.getByLabel("Name of the person who gave consent").fill("Mama Journey")
    await page.getByRole("checkbox", { name: /This is true/ }).check()
    await page.getByRole("button", { name: "Record consent" }).click()
    await expect(page.getByRole("button", { name: "Record consent" })).toHaveCount(0)

    await page.goto(`/account/requests/new?recipient=${recipientId}`)
    await page.getByRole("radio", { name: /Companionship, home and elderly support/ }).check()
    await page.getByRole("button", { name: "Continue" }).click()
    const start = new Date(Date.now() + 4 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" })
    await page.locator("#startDate").fill(start)
    await page.locator("#startTime").fill("09:00")
    await page.getByLabel("How many hours?").fill("5")
    await page.getByRole("button", { name: "Continue" }).click()
    await page.getByLabel("What would you like help with?").fill("Company, lunch and a short walk")
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByText("₦10,000").first()).toBeVisible() // the server's quote: 5 hours at ₦2,000
    await page.getByRole("button", { name: "Send request" }).click()
    await expect(page).toHaveURL(/\/account\/requests\/[0-9a-f-]{36}\?sent=1/)
    const requestId = page.url().match(/requests\/([0-9a-f-]{36})/)![1]

    // ---- Coordinator (two-step sign-in): shortlist the caregiver and send the profile
    const staff = await coordinatorClient(people.coord, password)
    const { data: sl, error: slError } = await staff.rpc("add_to_shortlist", { p_request_id: requestId, p_caregiver_id: cg!.id })
    expect(slError?.message).toBeUndefined()
    expect((await staff.rpc("confirm_shortlist_availability", { p_shortlist_id: sl, p_confirmed: true })).error).toBeNull()
    expect((await staff.rpc("send_shortlist", { p_request_id: requestId, p_shortlist_ids: [sl] })).error).toBeNull()

    // ---- Family: choose the caregiver and pay on Paystack's test checkout
    await page.goto(`/account/requests/${requestId}`)
    await page.getByRole("button", { name: "Choose Journey" }).click()
    await page.getByRole("button", { name: "Yes, choose Journey" }).click()
    await expect
      .poll(async () => (await db.from("bookings").select("id").eq("request_id", requestId).maybeSingle()).data?.id, { timeout: 15_000 })
      .toBeTruthy()
    const { data: booking } = await db.from("bookings").select("id, service_kobo, caregiver_net_kobo").eq("request_id", requestId).single()
    expect(booking!.service_kobo).toBe(1_000_000)
    expect(booking!.caregiver_net_kobo).toBe(800_000)

    await page.goto(`/account/bookings/${booking!.id}`)
    await page.getByRole("button", { name: /^Pay ₦10,300/ }).click()
    await page.waitForURL(/checkout\.paystack\.com/, { timeout: 30_000 })
    // Paystack's success test card: no PIN or OTP.
    const card = page.frameLocator("iframe").first()
    const scope = (await page.getByPlaceholder(/0000 0000/).count()) ? page : card
    await scope.getByPlaceholder(/0000 0000/).fill("4084 0840 8408 4081")
    await scope.getByPlaceholder(/MM ?\/ ?YY/).fill("12/30")
    await scope.getByPlaceholder(/123|CVV/).fill("408")
    await scope.getByRole("button", { name: /^Pay/ }).click()

    // The verified webhook (not the redirect) confirms the booking.
    await expect
      .poll(async () => (await db.from("bookings").select("status").eq("id", booking!.id).single()).data?.status, { timeout: 120_000, intervals: [3_000] })
      .toBe("confirmed")
    const { data: paid } = await db.from("payments").select("amount_kobo, fee_kobo, status").eq("booking_id", booking!.id).eq("status", "paid").single()
    expect(paid).toMatchObject({ amount_kobo: 1_030_000, fee_kobo: 30_000 })

    // ---- Caregiver: accept the offer and see the earnings
    const carerPage = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage()
    await carerPage.goto("/log-in")
    await carerPage.getByLabel("Email").fill(people.caregiver)
    await carerPage.getByLabel("Password").fill(password)
    await carerPage.getByRole("button", { name: "Log in" }).click()
    await carerPage.goto("/caregiver/offers")
    await carerPage.getByRole("button", { name: "Accept this offer" }).click()
    await expect(carerPage.getByRole("button", { name: "Accept this offer" })).toHaveCount(0)
    await carerPage.goto("/caregiver/earnings")
    await expect(carerPage.getByText("₦8,000").first()).toBeVisible()
  } finally {
    await cleanUp(db, made)
  }
})
