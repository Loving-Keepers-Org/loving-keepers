// Loving Keepers care icons: a 24-unit grid, 2px round strokes, the same weight as the lucide icons
// used elsewhere, so they read as one family. Most carry the "held" curve from the logo.
// Decorative: pair them with visible text.
type IconProps = { className?: string }

function Icon({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  )
}

export function OlderParentIcon(props: IconProps) {
  return <Icon {...props}><circle cx="8" cy="5.5" r="2.5"/><path d="M4.5 21v-6a3.5 3.5 0 0 1 7 0v6"/><path d="M18 21v-8.5a1.75 1.75 0 0 0-3.5 0"/></Icon>
}

export function ChildIcon(props: IconProps) {
  return <Icon {...props}><circle cx="12" cy="5" r="2.5"/><circle cx="12" cy="13.25" r="1.75"/><path d="M4 11.5a8 8 0 0 0 16 0"/></Icon>
}

export function HomeHelpIcon(props: IconProps) {
  return <Icon {...props}><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9 14a3 3 0 0 0 6 0"/></Icon>
}

export function AbroadIcon(props: IconProps) {
  return <Icon {...props}><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/></Icon>
}

export function CheckedIcon(props: IconProps) {
  return <Icon {...props}><path d="M12 3 5 6v5.5c0 4.5 3 7.5 7 9.5 4-2 7-5 7-9.5V6z"/><path d="M8.5 12a3.5 3.5 0 0 0 7 0"/><circle cx="12" cy="8.5" r="1.25"/></Icon>
}

export function CaregiverIcon(props: IconProps) {
  return <Icon {...props}><circle cx="12" cy="6" r="2.75"/><path d="M4 12.5a8 8 0 0 0 16 0"/><path d="M8 13a4 4 0 0 0 8 0"/></Icon>
}
