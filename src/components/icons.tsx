/** Our own small icons, on a 24-point grid. */
import type { ReactNode } from 'react'

const Icon = ({ children, size = 24 }: { children: ReactNode; size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.200"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)
type P = { size?: number }

/** Home: the front of a rook's tower. */
export const HomeIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5 20V9.500L4 8V4h3.500v2.500h2.700V4h3.600v2.500h2.700V4H20v4l-1 1.500V20z" />
    <path d="M10 20v-4.500a2 2 0 0 1 4 0V20" />
  </Icon>
)
/** Learn: a column of squares. */
export const LearnIcon = (p: P) => (
  <Icon {...p}>
    <rect x="8" y="3" width="8" height="18" rx="2" />
    <path d="M8 9h8M8 15h8" />
    <path d="M10 18h4M10 6h4" strokeWidth="2.600" />
  </Icon>
)
/** Puzzles: a square with a gap to fill. */
export const PuzzleIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M12 4v5M12 15v5M4 12h5M15 12h5" />
  </Icon>
)
/** Play: two players. */
export const PlayIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="8" cy="6.500" r="2.800" />
    <path d="M3.500 20c0-4 1.300-6.500 4.500-6.500S12.500 16 12.500 20z" />
    <path d="M14.500 4a2.800 2.800 0 1 1 0 5.200M16 13.600c3 .3 4.500 2.700 4.500 6.400h-4" />
  </Icon>
)
/** Progress: steps going up. */
export const ProgressIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4 20v-4h5v-4h5V8h6V4" />
    <path d="M4 20h16" />
  </Icon>
)
export const CloseIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
)
export const CheckIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5 12.500l4.500 4.500L19 7.500" />
  </Icon>
)
export const LockIcon = (p: P) => (
  <Icon {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2.500" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
)
export const ArrowIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
)
export const OutIcon = (p: P) => (
  <Icon {...p}>
    <path d="M9 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3M13 4h7v7M20 4l-9 9" />
  </Icon>
)
/** The streak: a small torch flame. */
export const FlameIcon = ({ size = 22 }: P) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path
      fill="currentColor"
      d="M12.600 2.300c.5 3.200-.7 4.900-2.300 6.700-1.900 2.100-4.300 4.200-4.300 7.500 0 3.600 2.800 6 6.100 6s6-2.500 6-6c0-2.300-1-4.100-2.100-5.600-.300 1.200-.9 2-1.800 2.500.5-4.100-.1-8.300-1.600-11.100z"
    />
  </svg>
)
/** A streak freeze: a snowflake. */
export const FreezeIcon = (p: P) => (
  <Icon {...p}>
    {[0, 60, 120].map((turn) => (
      <path key={turn} d="M12 2v20M9 4.300l3 3 3-3M9 19.700l3-3 3 3" transform={`rotate(${turn} 12 12)`} strokeWidth="1.900" />
    ))}
  </Icon>
)
export const GearIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="6.400" />
    <circle cx="12" cy="12" r="2" />
    <path
      d="M12 3.400v1.400M12 19.200v1.400M3.400 12h1.400M19.200 12h1.400M5.920 5.920l.99.99M17.090 17.090l.99.99M18.080 5.920l-.99.99M6.910 17.090l-.99.99"
      strokeWidth="3.600"
      strokeLinecap="butt"
    />
  </Icon>
)
/** The four stages of a lesson. */
export const ReadIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12 6.500C10 5 7.300 4.500 4 4.500v13.500c3.300 0 6 .5 8 2 2-1.500 4.700-2 8-2V4.500c-3.300 0-6 .5-8 2zM12 6.500V20" />
  </Icon>
)
export const AskIcon = (p: P) => (
  <Icon {...p}>
    <path d="M7.800 8.400a4.200 4.200 0 1 1 6.300 3.600c-1.300.8-2.100 1.600-2.100 3M12 19.300v.1" strokeWidth="2.600" />
  </Icon>
)
export const CoachIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6 4.500h12a2.500 2.500 0 0 1 2.500 2.500v6.500A2.500 2.500 0 0 1 18 16h-5.500L8 20v-4H6a2.500 2.500 0 0 1-2.500-2.500V7A2.500 2.500 0 0 1 6 4.500zM8 10.300h.1M12 10.300h.1M16 10.300h.1" />
  </Icon>
)
export const AimIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8.300" />
    <circle cx="12" cy="12" r="3.600" />
  </Icon>
)
/** This leads somewhere. */
export const MoreIcon = (p: P) => (
  <Icon {...p}>
    <path d="M9.500 5.500L16 12l-6.500 6.500" />
  </Icon>
)
