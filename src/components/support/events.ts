// Opens the support messenger from anywhere on a page that has it (a "Contact us" link, a help prompt).

export const SUPPORT_OPEN_EVENT = "lk:open-support"
/** Set once a browser has a conversation, so the messenger loads early and can show new replies. */
export const SUPPORT_ACTIVE_KEY = "lk_support_active"

export type SupportTab = "home" | "messages" | "help"

export function openSupport(tab: SupportTab = "home") {
  window.dispatchEvent(new CustomEvent(SUPPORT_OPEN_EVENT, { detail: { tab } }))
}
