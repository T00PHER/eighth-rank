/** My rating over time: one line, the next rank's mark, and the numbers on hover, tap or arrow keys. */
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { daysBetween, shortDay } from '../lib/dates'

type Point = { day: string; overall: number }
const TALL = 190
const PAD = { top: 22, right: 46, bottom: 26, left: 40 }

export function RatingChart({ log, mark, markName }: { log: Point[]; mark: number; markName: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(340)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setWide(Math.round(e.contentRect.width)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const values = log.map((p) => p.overall)
  const near = Number.isFinite(mark) && mark - Math.max(...values) < 400
  const { low, high, ticks } = scale(Math.min(...values, near ? mark : Infinity), Math.max(...values, near ? mark : -Infinity))
  const span = Math.max(1, daysBetween(log[0].day, log[log.length - 1].day))
  const x = (p: Point) => PAD.left + (daysBetween(log[0].day, p.day) / span) * (wide - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + ((high - v) / (high - low)) * (TALL - PAD.top - PAD.bottom)
  const last = log[log.length - 1]
  const focus = at === null ? null : log[at]

  const track = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left
    setAt(log.reduce((best, p, i) => (Math.abs(x(p) - px) < Math.abs(x(log[best]) - px) ? i : best), 0))
  }

  return (
    <div className="chart" ref={box}>
      <svg
        width={wide}
        height={TALL}
        tabIndex={0}
        role="img"
        aria-label={`Rating from ${log[0].overall} on ${shortDay(log[0].day)} to ${last.overall} on ${shortDay(last.day)}. The table below has every day.`}
        onPointerMove={track}
        onPointerDown={track}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          if (step) setAt(Math.min(log.length - 1, Math.max(0, (at ?? log.length - 1) + step)))
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={wide - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="axis num">
              {t}
            </text>
          </g>
        ))}
        {near && (
          <g>
            <line x1={PAD.left} x2={wide - PAD.right} y1={y(mark)} y2={y(mark)} className="mark-line" />
            <text x={PAD.left + 6} y={y(mark) - 6} className="mark-name">
              {markName} {mark}
            </text>
          </g>
        )}
        <text x={PAD.left} y={TALL - 6} className="axis">
          {shortDay(log[0].day)}
        </text>
        {log.length > 1 && (
          <text x={wide - PAD.right} y={TALL - 6} textAnchor="end" className="axis">
            {shortDay(last.day)}
          </text>
        )}
        {log.length > 1 && <polyline points={log.map((p) => `${x(p)},${y(p.overall)}`).join(' ')} className="line" />}
        {focus && <line x1={x(focus)} x2={x(focus)} y1={PAD.top - 8} y2={TALL - PAD.bottom} className="cross" />}
        <circle cx={x(focus ?? last)} cy={y((focus ?? last).overall)} r="5" className="dot" />
        <text x={x(last) + 11} y={y(last.overall) + 5} className="end num">
          {last.overall}
        </text>
      </svg>
      {focus && (
        <p className="tip" style={{ left: Math.min(wide - 96, Math.max(0, x(focus) - 48)) }}>
          <b className="num">{focus.overall}</b> {shortDay(focus.day)}
        </p>
      )}
      <details className="chart-table">
        <summary>Every day as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {[...log].reverse().map((p) => (
              <tr key={p.day}>
                <td>{shortDay(p.day)}</td>
                <td className="num">{p.overall}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** Clean round numbers around the data, three or four of them. */
function scale(min: number, max: number) {
  const step = max - min > 500 ? 200 : max - min > 180 ? 100 : 50
  const low = Math.floor((min - step / 4) / step) * step
  const high = Math.ceil((max + step / 4) / step) * step
  const ticks: number[] = []
  for (let t = low; t <= high; t += step) ticks.push(t)
  return { low, high, ticks }
}
