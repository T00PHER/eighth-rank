/**
 * The six rank pieces, drawn for this app: flat shapes on a shared foot, with the right half in
 * shade so they look folded from paper. The board itself uses react-chessboard's standard set.
 */
import { useId } from 'react'
import type { RankId } from '../config'

const FOOT = 'M13 43.5v-2.2c0-2 1.6-3.6 3.6-3.6h14.8c2 0 3.6 1.6 3.6 3.6v2.2z'

const SHAPES: Record<RankId, string[]> = {
  pawn: [
    'M24 9.2a6.9 6.9 0 1 1 0 13.8 6.9 6.9 0 0 1 0-13.8z',
    'M16.8 22.4h14.4c1 0 1.8.8 1.8 1.8s-.8 1.8-1.8 1.8H16.8c-1 0-1.8-.8-1.8-1.8s.8-1.8 1.8-1.8z',
    'M20.4 25.5h7.2c.2 4.6 1.6 8.6 4.2 12.6H16.2c2.6-4 4-8 4.2-12.6z',
  ],
  knight: [
    'M20.6 4.6l5.2 4.5c7 1.5 10.4 7.4 10 16.2-.2 4.900-1.200 8.900-2.400 12.800H16.400c.3-5.300 2.500-8.400 5-11.300 1.200-1.400 2-2.700 2.200-4.300l-6.300 3.500c-1.100.6-2.400.4-3.300-.4l-2-1.900c-.8-.8-.9-2-.2-2.900l7-9.200z',
  ],
  bishop: [
    'M24 3.600a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200z',
    'M24 7.600c5.300 3.900 8 7.700 8 11.500 0 3.100-1.600 5.500-3.900 6.900h-8.200c-2.300-1.400-3.900-3.800-3.900-6.900 0-3.800 2.700-7.600 8-11.500z',
    'M17.300 25.200h13.400c1 0 1.700.8 1.700 1.700s-.8 1.700-1.700 1.700H17.300c-1 0-1.700-.8-1.700-1.700s.8-1.700 1.700-1.700z',
    'M20.900 28h6.200c.2 3.800 1.500 6.900 3.900 10.100H17c2.400-3.200 3.700-6.300 3.900-10.100z',
  ],
  rook: [
    'M13.600 8.400c0-.8.6-1.400 1.400-1.400h3.200c.8 0 1.400.6 1.400 1.400v2.200h2V8.400c0-.8.600-1.400 1.400-1.400h2c.8 0 1.400.600 1.400 1.400v2.200h2V8.400c0-.800.600-1.400 1.400-1.400H33c.8 0 1.400.600 1.400 1.400v7.200c0 .900-.4 1.700-1.100 2.200L31 19.500H17l-2.300-1.700c-.7-.5-1.100-1.300-1.100-2.200z',
    'M18.300 20.700h11.400l1.700 17.400H16.600z',
  ],
  queen: [
    'M24 4.200a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z',
    'M11.300 9.300a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800z',
    'M36.700 9.300a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800z',
    'M24 8.700l5 9.700 7.600-5.400-4.300 14.300H15.700l-4.300-14.300 7.600 5.400z',
    'M17.300 28.500h13.400c.3 3.500 1.200 6.500 2.600 9.600H14.700c1.400-3.100 2.300-6.100 2.600-9.600z',
  ],
  king: [
    'M22.300 3.200h3.400v3.200h3.200v3.400h-3.200V14h-3.400V9.800h-3.200V6.400h3.200z',
    'M24 13.400c6.800 0 10.600 2 10.600 4.700 0 1.300-.5 3-1.200 5l-1.500 4.200H16.100l-1.500-4.200c-.7-2-1.200-3.700-1.200-5 0-2.700 3.800-4.700 10.600-4.700z',
    'M17.300 28.500h13.400c.3 3.500 1.200 6.500 2.600 9.600H14.700c1.400-3.100 2.300-6.100 2.600-9.600z',
  ],
}

type Props = { rank: RankId; size?: number | string; tone?: 'white' | 'forest' | 'ghost'; className?: string }

export function Piece({ rank, size = 48, tone = 'white', className }: Props) {
  const id = useId()
  const fill = tone === 'white' ? 'var(--white)' : tone === 'forest' ? 'var(--card)' : 'none'
  const shade = tone === 'white' ? 'var(--sand)' : 'var(--raised)'
  const paths = [...SHAPES[rank], FOOT]
  if (tone === 'ghost')
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeDasharray="2.500 2.200">
          {paths.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </svg>
    )
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true">
      <clipPath id={id}>
        {paths.map((d) => (
          <path key={d} d={d} />
        ))}
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="48" height="48" fill={fill} />
        <rect x="24" width="24" height="48" fill={shade} />
      </g>
      {rank === 'knight' && <circle cx="21.200" cy="14.200" r="1.500" fill={tone === 'white' ? 'var(--card)' : 'var(--sand)'} />}
      {rank === 'bishop' && (
        <path d="M24.800 12.800l3.400 4.600" stroke={tone === 'white' ? 'var(--card)' : 'var(--sand)'} strokeWidth="1.900" strokeLinecap="round" />
      )}
    </svg>
  )
}

/** The piece on a tile of the board: my rank at the top of the screen and on the ladder. */
export function Badge({ rank, size = 36, dim }: { rank: RankId; size?: number; dim?: boolean }) {
  return (
    <span className={dim ? 'badge dim' : 'badge'} style={{ width: size, height: size, borderRadius: size * 0.28 }}>
      <Piece rank={rank} size={size * 0.84} tone={dim ? 'white' : 'forest'} />
    </span>
  )
}
