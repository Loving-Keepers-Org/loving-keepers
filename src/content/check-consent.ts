// The consent a caregiver applicant gives to background checks. Each consent records the version
// it was given under, so change the version whenever the wording changes. Keep earlier wordings below
// so a recorded version can always be matched to the text the applicant agreed to.
//
// This is separate from the "consent_wording_version" setting, which versions the families' care consent.

export const CHECKS_WORDING_VERSION = "checks-2026-12-v2"

export const CHECKS_WORDING =
  "I agree that Loving Keepers may check my identity, home address and references, and keep the results, to decide whether I can offer care through Loving Keepers. My NIN may be checked against the NIMC record through Didit, the identity verification provider Loving Keepers uses. Loving Keepers keeps the result of that check, not my NIN."

/** Earlier wordings, by the version recorded with them. */
export const PREVIOUS_CHECKS_WORDINGS: Record<string, string> = {
  // Recorded under the shared consent_wording_version setting before the check consent had its own version.
  "2026-12-v1":
    "I agree that Loving Keepers may check my identity, home address and references, and keep the results, to decide whether I can offer care through Loving Keepers.",
}
