"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FormMessage } from "@/components/ui/field"
import { uploadToSignedUrl } from "@/lib/upload"
import { shrinkImage } from "@/lib/image"
import { createPhotoUpload, setPhoto } from "@/app/caregiver/actions"

export function PhotoUpload({ currentUrl }: { currentUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  function upload(file: File) {
    setError(null)
    setDone(false)
    start(async () => {
      try {
        const blob = await shrinkImage(file, 1200)
        const ticket = await createPhotoUpload({ contentType: blob.type || file.type, size: blob.size })
        if (!ticket.ok) return setError(ticket.message)
        const uploaded = await uploadToSignedUrl("caregiver-photos", ticket.path, ticket.token, blob)
        if (!uploaded) return setError("The upload stopped. Check your connection and try again.")
        const saved = await setPhoto(ticket.path)
        if (!saved.ok) return setError(saved.message ?? "We could not save the photo.")
        setDone(true)
        router.refresh()
      } catch {
        setError("Something went wrong with the upload. Refresh the page and try again.")
      } finally {
        if (input.current) input.current.value = ""
      }
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="font-bold">Your photo</p>
      <p className="text-base text-muted-foreground">
        A clear, recent photo of your face. Families see it when we suggest you.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        {currentUrl ? (
          // Signed link, valid for 10 minutes.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={currentUrl} alt="Your photo" width={96} height={96} className="size-24 rounded-md object-cover" />
        ) : (
          <div aria-hidden className="size-24 rounded-md bg-mist" />
        )}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          id="photo"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        <Button type="button" variant="outline" loading={pending} onClick={() => input.current?.click()}>
          {currentUrl ? "Change photo" : "Add photo"}
        </Button>
      </div>
      {done && !pending && (
        <p role="status" className="font-bold text-primary">
          Photo saved.
        </p>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  )
}
