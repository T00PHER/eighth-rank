/** Otto's portrait: a pawn with a face, drawn for this app. */
export const Face = ({ size = 56 }: { size?: number }) => (
  <svg viewBox="0 0 56 56" width={size} height={size} className="face" aria-hidden="true">
    <rect width="56" height="56" rx="16" fill="var(--sand)" />
    <path d="M12 56c0-9.500 6-14.500 16-14.500S44 46.500 44 56z" fill="var(--card)" />
    <path d="M17 41.500c0-2 1.500-3.500 3.500-3.500h15c2 0 3.500 1.500 3.500 3.500S37.500 45 35.500 45h-15c-2 0-3.500-1.500-3.500-3.500z" fill="var(--raised)" />
    <circle cx="28" cy="23" r="14.500" fill="var(--card)" />
    <circle cx="22.500" cy="22" r="2.300" fill="var(--white)" />
    <circle cx="33.500" cy="22" r="2.300" fill="var(--white)" />
    <path d="M22.500 28.500c1.500 2 3.300 3 5.500 3s4-1 5.500-3" fill="none" stroke="var(--white)" strokeWidth="2.200" strokeLinecap="round" />
  </svg>
)
