/** My rating at a glance: where it started, where it is, and the next rank's mark as a dashed line. */
import { daysBetween } from '../lib/dates'

type Props = { log: { day: string; overall: number }[]; now: number; mark?: { at: number; name: string } }

const WIDE = 376
const TALL = 92
const PAD = { top: 12, right: 62, bottom: 22, left: 16 }

export function Climb({ log, now, mark }: Props) {
  const points = log.slice(-40)
  const values = [...points.map((p) => p.overall), now, ...(mark ? [mark.at] : [])]
  const low = Math.min(...values)
  const high = Math.max(...values, low + 50)
  const y = (v: number) => PAD.top + ((high - v) / (high - low)) * (TALL - PAD.top - PAD.bottom)
  const days = points.length ? Math.max(1, daysBetween(points[0].day, points[points.length - 1].day)) : 1
  // A single day stands at the start, with the climb still ahead of it.
  const x = (day: string) => PAD.left + 4 + (daysBetween(points[0].day, day) / days) * (WIDE - PAD.left - PAD.right - 8)
  const line = points.map((p) => [x(p.day), y(p.overall)])
  const end = line[line.length - 1]
  return (
    <svg className="climb" viewBox={`0 0 ${WIDE} ${TALL}`} aria-hidden="true">
      {mark && (
        <>
          <path d={`M${PAD.left} ${y(mark.at)}H${WIDE - PAD.right + 4}`} className="climb-mark" />
          <text x={WIDE - PAD.right + 10} y={y(mark.at) + 4.500} className="climb-word">
            {mark.name}
          </text>
        </>
      )}
      {end && (
        <>
          {line.length > 1 && (
            <>
              <path d={`M${line.map((p) => p.join(' ')).join('L')}V${TALL}H${line[0][0]}z`} className="climb-fill" />
              <path d={`M${line.map((p) => p.join(' ')).join('L')}`} className="climb-line" />
            </>
          )}
          <circle cx={end[0]} cy={end[1]} r="5" className="climb-dot" />
          <text x={end[0] + 12} y={end[1] + 6} className="climb-now">
            {now}
          </text>
        </>
      )}
    </svg>
  )
}
