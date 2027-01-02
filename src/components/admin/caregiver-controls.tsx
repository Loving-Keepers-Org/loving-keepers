"use client"

import { FileViewerButton } from "@/components/ui/file-viewer"
import { staffFileLink } from "@/app/admin/caregivers/actions"

/** Opens an applicant's private document or photo in the in-app viewer, through a fresh 10-minute link. */
export function OpenFile({
  bucket,
  path,
  label,
  title,
  className,
}: {
  bucket: "caregiver-documents" | "caregiver-photos"
  path: string
  label: React.ReactNode
  title?: string
  className?: string
}) {
  return (
    <FileViewerButton
      title={title ?? (typeof label === "string" ? label : "File")}
      getUrl={() => staffFileLink({ bucket, path })}
      className={className ?? "inline-flex min-h-11 items-center font-bold text-foreground underline underline-offset-4 hover:text-accent-hover"}
    >
      {label}
    </FileViewerButton>
  )
}
