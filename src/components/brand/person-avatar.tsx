import { cn } from "cn"

/**
 * A person's photo, or, until there is one, their initials held in the brand's cupped curve.
 * Plain <img>: the photo is a short-lived signed link from private storage, so it is not cached
 * or resized by the image optimiser.
 */
export function PersonAvatar({
  name,
  photoUrl,
  size = 64,
  className,
}: {
  name: string
  photoUrl?: string | null
  size?: number
  className?: string
}) {
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        width={size}
        height={size}
        className={cn("shrink-0 rounded-full bg-mist object-cover", className)}
        style={{ width: size, height: size }}
      />
    )
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <circle cx="32" cy="32" r="32" fill="var(--mist)" />
      <text
        x="32"
        y="28"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="var(--text)"
        style={{ font: "800 20px var(--font-nunito), system-ui, sans-serif" }}
      >
        {initials}
      </text>
      <path d="M19 42a13 13 0 0 0 26 0" fill="none" stroke="var(--text-muted)" strokeWidth="3" strokeLinecap="round" opacity=".55" />
    </svg>
  )
}
