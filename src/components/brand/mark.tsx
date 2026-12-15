// The "Held" mark: a person held in two cupped arms. Same drawing as public/brand/mark.svg.
export function Mark({ className, tone = "colour" }: { className?: string; tone?: "colour" | "white" }) {
  const main = tone === "white" ? "#FFFFFF" : "var(--accent)"
  return (
    <svg viewBox="8 8 48 48" aria-hidden="true" focusable="false" className={className}>
      <circle cx="32" cy="18" r="7" fill={main} />
      <path d="M12 29.5a20 20 0 0 0 40 0" fill="none" stroke={main} strokeWidth="6" strokeLinecap="round" />
      <path d="M23 32.5a9 9 0 0 0 18 0" fill="none" stroke="var(--sage)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}

/** The signature highlight: the mark's cupped curve drawn under one key phrase. */
export function HeldUnderline({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 100 12"
        preserveAspectRatio="none"
        className="absolute -bottom-[0.18em] left-0 h-[0.28em] w-full"
      >
        <path d="M3 3 Q50 15 97 3" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  )
}
