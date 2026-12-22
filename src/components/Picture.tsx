/** A small still picture of a position, for cards and lists. It isn't for playing on: see Board. */
import type { ReactNode } from 'react'
import { defaultPieces } from 'react-chessboard'
import type { View } from '../content/pictures'
import type { Side } from '../content/types'
import { Arrows } from './Board'

/** File and row of a square as I see it, counted from the top left corner. */
const seen = (square: string, side: Side) => {
  const x = square.charCodeAt(0) - 97
  const y = 8 - Number(square[1])
  return side === 'w' ? [x, y] : [7 - x, 7 - y]
}

export function Picture({ view, className = '', children }: { view: View; className?: string; children?: ReactNode }) {
  const { fen, side, arrows = [], part } = view
  const [a, b] = part ? [seen(part.slice(0, 2), side), seen(part.slice(2), side)] : [[0, 0], [7, 7]]
  const [x, y] = [Math.min(a[0], b[0]), Math.min(a[1], b[1])]
  const [wide, tall] = [Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1]
  const rows = fen.split(' ')[0].split('/')
  const pieces = rows.flatMap((row, r) =>
    [...row.replace(/\d/g, (n) => ' '.repeat(Number(n)))].flatMap((p, f) => (p === ' ' ? [] : [{ p, square: `${String.fromCharCode(97 + f)}${8 - r}` }])),
  )
  return (
    <span className={`picture ${className}`} style={{ aspectRatio: `${wide} / ${tall}` }} data-fen={fen} aria-hidden="true">
      <span className="picture-board" style={{ width: `${800 / wide}%`, left: `${(-100 * x) / wide}%`, top: `${(-100 * y) / tall}%` }}>
        {pieces.map(({ p, square }) => {
          const Art = defaultPieces[`${p === p.toUpperCase() ? 'w' : 'b'}${p.toUpperCase()}`]
          const [left, top] = seen(square, side)
          return (
            <span key={square} style={{ left: `${12.5 * left}%`, top: `${12.5 * top}%` }}>
              <Art />
            </span>
          )
        })}
        {arrows.length > 0 && <Arrows list={arrows} side={side} />}
      </span>
      {children}
    </span>
  )
}
