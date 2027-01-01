import { describe, expect, it } from "vitest"
import { buttonLabel, renderEmailHtml, textFooter } from "./layout"

const text = [
  "Hello Ngozi,",
  "Your payment is received and the booking is confirmed.",
  "Care: Companionship for Papa\nFrom: Tue 24 Dec, 9:00 am",
  "Your receipt is here:\nhttps://www.lovingkeepers.com/account/bookings/b1",
  "Questions? See https://www.lovingkeepers.com/faq for answers.",
  "Loving Keepers",
].join("\n\n")

describe("email layout", () => {
  const html = renderEmailHtml("Booking confirmed", text)

  it("is a complete document with the logo as a PNG and the subject as title", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true)
    expect(html).toContain("<title>Booking confirmed</title>")
    expect(html).toMatch(/<img src="https:\/\/[^"]+\/brand\/logo-email\.png"[^>]*alt="Loving Keepers"/)
  })

  it("turns a link on its own line into a labelled button and keeps the line before it", () => {
    expect(html).toContain("Your receipt is here:")
    expect(html).toMatch(/<a href="https:\/\/www\.lovingkeepers\.com\/account\/bookings\/b1"[^>]*>See the booking<\/a>/)
  })

  it("links a web address inside a sentence", () => {
    expect(html).toContain('<a href="https://www.lovingkeepers.com/faq"')
    expect(html).toContain("</a> for answers.")
  })

  it("shows list items with bullets", () => {
    expect(renderEmailHtml("s", "You can:\n- see visits\n- get messages")).toContain("You can:<br>\u2022 see visits<br>\u2022 get messages")
  })

  it("keeps line breaks inside a paragraph", () => {
    expect(html).toContain("Care: Companionship for Papa<br>From: Tue 24 Dec, 9:00 am")
  })

  it("uses the first real sentence as the inbox preview, not the greeting", () => {
    expect(html).toMatch(/<div style="display:none[^>]*>Your payment is received/)
  })

  it("escapes anything people typed", () => {
    const out = renderEmailHtml("<b>Hi</b>", "Hello,\n\nReason: <script>alert(1)</script> & \"quotes\"")
    expect(out).not.toContain("<script>")
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;")
    expect(out).toContain("<title>&lt;b&gt;Hi&lt;/b&gt;</title>")
  })

  it("does not make a button from a link that is not alone on its line", () => {
    expect(renderEmailHtml("s", "See javascript:alert(1) now")).not.toContain('href="javascript')
  })

  it("names buttons after where they lead", () => {
    expect(buttonLabel("https://x/caregiver/offers")).toBe("See the offer")
    expect(buttonLabel("https://x/account/bookings/b1/receipt")).toBe("See the receipt")
    expect(buttonLabel("https://x/sign-up")).toBe("Create your account")
    expect(buttonLabel("https://x/somewhere-new")).toBe("Open Loving Keepers")
  })

  it("puts the contact address and privacy link in both copies", () => {
    expect(html).toContain("mailto:hello@lovingkeepers.com")
    expect(html).toContain("/privacy")
    expect(textFooter()).toContain("hello@lovingkeepers.com")
  })
})
