import Link from "next/link"
import { LegalPage, type LegalSection } from "@/components/site/legal"
import { COMPANY } from "@/content/company"
import { pageMetadata } from "@/lib/site/metadata"

export const metadata = pageMetadata({
  title: "Privacy notice",
  description:
    "What information Loving Keepers holds about families, people receiving care and caregivers, why, who can see it, how long we keep it and your rights under the Nigeria Data Protection Act 2023.",
  path: "/privacy",
})

export default function PrivacyPage() {
  const contact = COMPANY.email ? <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> : "the contact details at the foot of this page"

  const sections: LegalSection[] = [
    {
      id: "who",
      heading: "Who is responsible for your information",
      body: (
        <p>
          {COMPANY.legalName}
          {COMPANY.cacNumber ? ` (${COMPANY.cacNumber})` : ""} decides how your information is used and is responsible for it under the Nigeria
          Data Protection Act 2023. Contact us about anything in this notice at {contact}.
        </p>
      ),
    },
    {
      id: "what",
      heading: "What we hold",
      body: (
        <>
          <p>
            <strong>If you book care:</strong> your name, email, phone number and country; the details of the person receiving care (name, age
            group, address, languages, routines, mobility and any health notes you choose to give, and the Special Needs Support Passport if
            you fill it in); an emergency contact; the people in your Family Care Circle; your bookings, payments, refunds, ratings and any
            problems you report.
          </p>
          <p>
            <strong>If you apply to be a caregiver:</strong> your name, contact details, date of birth, photo, experience, languages, services,
            areas and availability; your ID, certificates and the details of your references; the results of our checks; the name of your bank
            and the last digits of your account (Paystack holds the full number); your offers, visits, earnings and reliability record.
          </p>
          <p>
            <strong>If you join the caregiver waitlist:</strong> your name, mobile number (and whether you use WhatsApp on it), email if you
            give it, state and town, the care you can give, your experience, when you can work and anything else you tell us. We use it only to
            contact you about caregiver work.
          </p>
          <p>
            <strong>If you message us in the help chat:</strong> your messages, the name and email you give us (or your account, if you are
            signed in) and the page you started from. Coordinators read them to answer you.
          </p>
          <p>
            <strong>During a visit:</strong> the time and place of each check-in and check-out, notes the caregiver leaves, and the location
            when the emergency or incident button is pressed.
          </p>
          <p>
            <strong>When you use the site:</strong> sign-in records and the essential cookies described in our{" "}
            <Link href="/cookies">cookie notice</Link>.
          </p>
        </>
      ),
    },
    {
      id: "why",
      heading: "Why we use it",
      body: (
        <ul>
          <li>To match families with caregivers, arrange and confirm bookings, and take and refund payments, as our agreement with you needs.</li>
          <li>To check caregivers before they work with families, and to keep everyone safe during visits and in an emergency.</li>
          <li>To send the messages about your bookings that you need, by email and text.</li>
          <li>To keep the records the law requires, such as payment records for tax.</li>
          <li>To look into problems, prevent fraud and improve the service.</li>
        </ul>
      ),
    },
    {
      id: "sensitive",
      heading: "Health details and children",
      body: (
        <>
          <p>
            Health notes, special needs and children&apos;s routines are sensitive. We ask only for what a caregiver needs to give safe care,
            and we use it only for that. We record the consent of the person receiving care, or of the person with legal authority to act for
            them, with the date and the wording they agreed to.
          </p>
          <p>Accounts are for adults. Information about children is given by their parents or guardians.</p>
        </>
      ),
    },
    {
      id: "who-sees",
      heading: "Who can see it",
      body: (
        <>
          <ul>
            <li>
              <strong>The caregiver you book</strong> sees the address and care notes only once the booking is confirmed and paid, and only for
              the bookings they are assigned to.
            </li>
            <li>
              <strong>Family Care Circle members</strong> see only what you allow for the people you chose.
            </li>
            <li>
              <strong>Families</strong> see a caregiver&apos;s profile (name, photo, experience, languages and ratings), never their documents or
              bank details.
            </li>
            <li>
              <strong>Our coordinators and admins</strong> see what they need to run bookings. They sign in with two-step verification, and their
              changes are recorded.
            </li>
          </ul>
          <p>We use these companies to run the service. They act on our instructions:</p>
          <ul>
            <li>Supabase, for our database, sign-in and file storage</li>
            <li>Vercel, for hosting the site</li>
            <li>Paystack, for payments, refunds and paying caregivers</li>
            <li>Didit, for checking a caregiver applicant&apos;s NIN against the NIMC record (we keep the result, not the NIN)</li>
            <li>Resend, for sending email</li>
            <li>Geoapify, for suggesting addresses as you type one (it receives what you type, not who you are)</li>
          </ul>
          <p>
            Some of them store or process information outside Nigeria. Where that happens, we rely on the safeguards the Nigeria Data Protection
            Act 2023 requires. We do not sell your information or use it for advertising.
          </p>
        </>
      ),
    },
    {
      id: "security",
      heading: "How we protect it",
      body: (
        <ul>
          <li>Access rules in the database decide who can read each record, so a family sees only its own information.</li>
          <li>Documents and photos are in private storage and open only through links that expire within minutes.</li>
          <li>Full ID numbers are not shown on screen.</li>
          <li>Every change our staff make to people, money or settings is recorded.</li>
        </ul>
      ),
    },
    {
      id: "keep",
      heading: "How long we keep it",
      body: (
        <ul>
          <li>Documents from caregiver applications that are not accepted are deleted after 6 months.</li>
          <li>Booking and payment records are kept for 6 years, for tax.</li>
          <li>Waitlist details are kept until you apply or ask us to remove you.</li>
          <li>Other information is kept while your account is open, and deleted or anonymised when you ask us to close it, unless the law needs us to keep it.</li>
        </ul>
      ),
    },
    {
      id: "rights",
      heading: "Your rights",
      body: (
        <>
          <p>Under the Nigeria Data Protection Act 2023 you can ask us to:</p>
          <ul>
            <li>give you a copy of the information we hold about you</li>
            <li>correct anything that is wrong</li>
            <li>delete your information, where we do not need to keep it by law</li>
            <li>stop or limit how we use it, or withdraw a consent you gave</li>
            <li>send your information to you or another service in a common format</li>
          </ul>
          <p>
            Write to us at {contact}. We may ask you to confirm who you are first. If you are not happy with our answer, you can complain to the
            Nigeria Data Protection Commission.
          </p>
        </>
      ),
    },
    {
      id: "changes",
      heading: "Changes to this notice",
      body: <p>If we change how we use your information, we will update this page and the date at the top, and tell you if the change affects you.</p>,
    },
  ]

  return (
    <LegalPage
      title="Privacy notice"
      intro={<p>We look after information about families, the people they care for and our caregivers. This is what we hold and why.</p>}
      sections={sections}
    />
  )
}
