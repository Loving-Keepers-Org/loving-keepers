"use client"

import { Field } from "@/components/ui/field"
import { Dropdown } from "@/components/ui/pickers"
import { PhoneField } from "@/components/ui/phone-field"
import { COUNTRIES } from "@/lib/countries"
import { ALL_DIAL } from "@/lib/dial-codes"

/**
 * "Country you live in" then "Mobile number", for sign-up and account setup. The phone's country
 * code starts from the country chosen, until a number is typed.
 */
export function CountryAndPhone({
  country,
  phone,
  onCountry,
  onPhone,
  errors,
}: {
  country: string
  phone: string
  onCountry: (v: string) => void
  onPhone: (v: string) => void
  errors: { country?: string; phone?: string }
}) {
  const dialCountry = ALL_DIAL.some((c) => c.iso === country) ? country : "NG"
  return (
    <>
      <Field id="country" label="Country you live in" error={errors.country}>
        {(a) => <Dropdown {...a} value={country} onChange={onCountry} options={COUNTRIES.map(([value, label]) => ({ value, label }))} />}
      </Field>
      <Field float="fixed" id="phone" label="Mobile number" hint="Our team uses it to reach you about bookings." error={errors.phone}>
        {(a) => <PhoneField key={phone ? "typed" : dialCountry} {...a} value={phone} onChange={onPhone} defaultCountry={dialCountry} />}
      </Field>
    </>
  )
}
