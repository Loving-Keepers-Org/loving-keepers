// Sign-in and account security emails. Supabase makes the one-time codes and links; the Send Email
// hook (/api/auth/send-email) passes them here, so these are written and branded like every other
// message. Not queued: they are sent at once, while the person waits.
import { SITE, email, signOff } from "./format"

export type AuthAction =
  | "signup"
  | "invite"
  | "magiclink"
  | "recovery"
  | "email_change"
  | "email"
  | "reauthentication"
  | "password_changed_notification"
  | "email_changed_notification"
  | "phone_changed_notification"
  | "identity_linked_notification"
  | "identity_unlinked_notification"
  | "mfa_factor_enrolled_notification"
  | "mfa_factor_unenrolled_notification"

export type AuthContext = {
  /** The link to open, for actions that have one. */
  link?: string
  /** The 6-digit code, for actions that use one. */
  code?: string
  /** The account's email address. */
  email?: string
  /** For an email change: the address being changed to. */
  newEmail?: string
  /** For an email change notice: the address it was changed from. */
  oldEmail?: string
  /** For a connected sign-in method: its name, e.g. Google. */
  provider?: string
  /** For an email change: whether this copy goes to the current address (true) or the new one. */
  toCurrent?: boolean
}

export type AuthEmail = { subject: string; text: string; labels: Record<string, string> }

const ignore = "If you did not ask for this, you can ignore this email. Nothing will change."
const notYou = `If this was not you, reset your password straight away (${SITE}/forgot-password) and write to hello@lovingkeepers.com.`

const providerName = (p?: string) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : "A sign-in method")

/** The email for one Supabase action, or null if we do not send that kind. */
export function authEmail(action: string, c: AuthContext): AuthEmail | null {
  const link = c.link ?? ""
  const button = (label: string) => (link ? { [link]: label } : {})
  switch (action as AuthAction) {
    case "signup":
      return {
        subject: "Confirm your email for Loving Keepers",
        text: email(
          "Hello,",
          `Thank you for creating a Loving Keepers account. Please confirm this is your email address${c.email ? ` (${c.email})` : ""} to finish.`,
          link,
          "The link works once. If it has expired, write to hello@lovingkeepers.com and we will help.",
          "If you did not create an account, you can ignore this email.",
          signOff,
        ),
        labels: button("Confirm my email"),
      }
    case "invite":
      return {
        subject: "You are invited to Loving Keepers",
        text: email("Hello,", "You have been invited to create a Loving Keepers account.", link, signOff),
        labels: button("Accept the invitation"),
      }
    case "magiclink":
      return {
        subject: "Your Loving Keepers log-in link",
        text: email("Hello,", "Use this link to log in to Loving Keepers. It works once.", link, ignore, signOff),
        labels: button("Log in"),
      }
    case "recovery":
      return {
        subject: "Reset your Loving Keepers password",
        text: email(
          "Hello,",
          `We received a request to reset the password for your Loving Keepers account${c.email ? ` (${c.email})` : ""}.`,
          link,
          "The link works once and only for a short time. If it has expired, ask for a new one on the log-in page.",
          "If you did not ask for this, you can ignore this email. Your password stays the same.",
          signOff,
        ),
        labels: button("Choose a new password"),
      }
    case "email_change":
      return c.toCurrent
        ? {
            subject: "Confirm changing your Loving Keepers email address",
            text: email(
              "Hello,",
              `Someone asked to change the email address on your Loving Keepers account from ${c.email ?? "this address"} to ${c.newEmail ?? "a new address"}. Confirm it was you:`,
              link,
              `If this was not you, do not open the link, and write to hello@lovingkeepers.com.`,
              signOff,
            ),
            labels: button("Confirm the change"),
          }
        : {
            subject: "Confirm your new email address for Loving Keepers",
            text: email(
              "Hello,",
              `Please confirm ${c.newEmail ?? "this address"} as the new email address for your Loving Keepers account.`,
              link,
              ignore,
              signOff,
            ),
            labels: button("Confirm my new email"),
          }
    case "email":
      return {
        subject: `Your Loving Keepers code: ${c.code ?? ""}`.trim(),
        text: email(
          "Hello,",
          c.code ? `Your code is ${c.code}. Do not share it with anyone.` : null,
          link ? "Or log in with this link:" : null,
          link,
          ignore,
          signOff,
        ),
        labels: button("Log in"),
      }
    case "reauthentication":
      return {
        subject: `Your Loving Keepers code: ${c.code ?? ""}`.trim(),
        text: email(
          "Hello,",
          `To confirm it is you, enter this code: ${c.code ?? ""}. Do not share it with anyone, including anyone who says they work for Loving Keepers.`,
          ignore,
          signOff,
        ),
        labels: {},
      }
    case "password_changed_notification":
      return {
        subject: "Your Loving Keepers password was changed",
        text: email("Hello,", "The password for your Loving Keepers account was just changed.", notYou, signOff),
        labels: {},
      }
    case "email_changed_notification":
      return {
        subject: "Your Loving Keepers email address was changed",
        text: email(
          "Hello,",
          `The email address on your Loving Keepers account was changed${c.oldEmail ? ` from ${c.oldEmail}` : ""}${c.email ? ` to ${c.email}` : ""}.`,
          "If this was not you, write to hello@lovingkeepers.com straight away.",
          signOff,
        ),
        labels: {},
      }
    case "phone_changed_notification":
      return {
        subject: "Your Loving Keepers phone number was changed",
        text: email("Hello,", "The mobile number on your Loving Keepers account was just changed.", notYou, signOff),
        labels: {},
      }
    case "identity_linked_notification":
      return {
        subject: `${providerName(c.provider)} was connected to your Loving Keepers account`,
        text: email(
          "Hello,",
          `You can now log in to Loving Keepers with ${c.provider ? providerName(c.provider) : "a new sign-in method"}.`,
          notYou,
          signOff,
        ),
        labels: {},
      }
    case "identity_unlinked_notification":
      return {
        subject: `${providerName(c.provider)} was disconnected from your Loving Keepers account`,
        text: email(
          "Hello,",
          `${c.provider ? providerName(c.provider) : "A sign-in method"} can no longer be used to log in to your Loving Keepers account.`,
          notYou,
          signOff,
        ),
        labels: {},
      }
    case "mfa_factor_enrolled_notification":
      return {
        subject: "Two-step sign-in was set up on your account",
        text: email("Hello,", "An authenticator app was just set up for two-step sign-in on your Loving Keepers account.", notYou, signOff),
        labels: {},
      }
    case "mfa_factor_unenrolled_notification":
      return {
        subject: "Two-step sign-in was removed from your account",
        text: email("Hello,", "An authenticator app was just removed from two-step sign-in on your Loving Keepers account.", notYou, signOff),
        labels: {},
      }
    default:
      return null
  }
}
