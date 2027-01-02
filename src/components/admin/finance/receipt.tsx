"use client"

import { FileViewerButton } from "@/components/ui/file-viewer"
import { receiptLink } from "@/app/admin/finance/actions"

export function ReceiptButton({ path }: { path: string }) {
  return (
    <FileViewerButton title="Receipt" getUrl={() => receiptLink({ path })} className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
      Receipt
    </FileViewerButton>
  )
}
