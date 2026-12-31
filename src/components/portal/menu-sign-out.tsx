import { LogOut } from "lucide-react"
import { signOut } from "@/app/(auth)/actions"

/** Log out, as a row in the account menu. */
export function MenuSignOut() {
  return (
    <form action={signOut}>
      <button type="submit" className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-mist focus-visible:outline-3 focus-visible:outline-ring">
        <LogOut aria-hidden className="size-5" />
        Log out
      </button>
    </form>
  )
}
