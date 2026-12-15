import { Button } from "@/components/ui/button"
import { signOut } from "@/app/(auth)/actions"

export function SignOutButton({ variant = "outline" }: { variant?: "outline" | "link" }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant={variant}>
        Log out
      </Button>
    </form>
  )
}
