import { cn } from "cn"

/**
 * The non-clinical notice, worded as the handover document asks. Shown on the home, services,
 * pricing, safety and custom placement pages, and above the booking confirmation.
 */
export const NON_CLINICAL_NOTICE =
  "Our caregivers are not doctors, nurses or medical specialists. They provide caregiving, companionship and non-clinical practical support only. Customers must not ask our caregivers to carry out medical procedures, give treatment or medical advice, or perform clinical duties. If you need nursing care, medical treatment, therapy or specialist clinical support, please engage an appropriately qualified and registered healthcare professional."

export function NonClinicalNotice({ className }: { className?: string }) {
  return (
    <aside aria-label="Important notice" className={cn("rounded-xl border-l-4 border-foreground bg-surface p-5 sm:p-6", className)}>
      <p className="font-bold">Important notice</p>
      <p className="mt-2 max-w-[80ch] text-muted-foreground">{NON_CLINICAL_NOTICE}</p>
    </aside>
  )
}
