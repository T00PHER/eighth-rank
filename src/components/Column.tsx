/**
 * The column: one file of a chessboard for each stretch of the climb, seven lessons high with the
 * promotion exam on the eighth square. My piece stands on the square I'm working on.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { CHECKPOINT, KING_US_CHESS_RATING, type RankId } from '../config'
import { isOpen, type Door } from '../lib/gate'
import { columnSquares, currentColumn, examMark, lessonNumber, nextRank, type Square } from '../lib/path'
import { useApp } from '../lib/store'
import { go } from '../router'
import { CheckIcon, LockIcon } from './icons'
import { Piece } from './Piece'

/** Where my piece was last drawn, so it climbs from there the next time it's on screen. */
const lastRow = new Map<string, number>()

type Props = {
  rank: RankId
  column: number
  /** strip: squares only. tall: bigger squares. named: every square with its lesson. */
  size: 'strip' | 'tall' | 'named'
  /** Starts the climb from this row, after a finished lesson. */
  fromRow?: number
}

export function Column({ rank, column, size, fromRow }: Props) {
  const s = useApp()
  const squares = columnSquares(s, rank, column)
  const here = squares.find((q) => q.state === 'here')?.row ?? -1
  const key = `${rank}-${column}`
  const [row, setRow] = useState(() => fromRow ?? lastRow.get(key) ?? here)
  useEffect(() => {
    if (here < 0) return
    // One frame on the old square first, so the browser has something to move from.
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setRow(here)
        lastRow.set(key, here)
      }),
    )
    return () => cancelAnimationFrame(id)
  }, [here, key])

  return (
    <div className={`column ${size}`} data-rank={rank} data-here={here}>
      <ol>
        {[...squares].reverse().map((q) => (
          <Row key={q.row} q={q} rank={rank} column={column} named={size === 'named'} />
        ))}
      </ol>
      {here >= 0 && (
        <span className="column-piece" style={{ transform: `translateY(${-100 * row}%)` }}>
          {/* White on the dark squares, Forest on the light ones, so it always stands out. */}
          <Piece rank={rank} size="84%" tone={row % 2 ? 'forest' : 'white'} />
        </span>
      )}
    </div>
  )
}

function Row({ q, rank, column, named }: { q: Square; rank: RankId; column: number; named: boolean }) {
  const s = useApp()
  const next = nextRank(rank)
  const door: Door | null = q.lesson
    ? { to: 'lesson', id: q.lesson.id }
    : q.top === 'exam'
      ? { to: 'exam', rank }
      : q.top === 'checkpoint'
        ? { to: 'checkpoint', rank, column }
        : null
  const open = !!door && isOpen(s, door)
  const inside: ReactNode = (
    <>
      <span className={`cell ${q.row % 2 ? 'light' : 'dark'} ${q.state}`}>
        <span className="cell-number num">{q.row + 1}</span>
        {q.top && q.top !== 'checkpoint' && next && q.state === 'ahead' && (
          <Piece rank={next.id} size="78%" tone="ghost" className="cell-ghost" />
        )}
        {named && q.state === 'done' && <CheckIcon size={22} />}
        {named && q.top === 'checkpoint' && q.state !== 'done' && <span className="cell-ten num">{CHECKPOINT.puzzles}</span>}
      </span>
      {named && <Label q={q} rank={rank} open={open} />}
    </>
  )
  return (
    <li className={q.state}>
      {named && open ? (
        <button className="column-row" onClick={() => go(door!)}>
          {inside}
        </button>
      ) : (
        <div className="column-row">{inside}</div>
      )}
    </li>
  )
}

function Label({ q, rank, open }: { q: Square; rank: RankId; open: boolean }) {
  const { p } = useApp()
  if (q.top) {
    const next = nextRank(rank)
    const left = Math.ceil(examMark(rank) - p.ratings.overall.r)
    if (q.top === 'checkpoint')
      return (
        <span className="column-label">
          <b>Checkpoint</b>
          <small>{CHECKPOINT.puzzles} puzzles from this column</small>
        </span>
      )
    if (q.top === 'king')
      return (
        <span className="column-label">
          <b>King</b>
          <small>A real {KING_US_CHESS_RATING} US Chess rating. Puzzles can’t earn it.</small>
        </span>
      )
    return (
      <span className="column-label">
        <b>Promotion exam</b>
        <small>
          {q.state === 'done'
            ? `Passed. You became a ${next!.name}.`
            : rank !== p.rank
              ? `Opens at ${examMark(rank)}`
              : left > 0
                ? `Opens at ${examMark(rank)}: ${left} point${left === 1 ? '' : 's'} to go`
                : open
                  ? 'Open'
                  : 'Rating reached. Finish the lessons.'}
        </small>
      </span>
    )
  }
  if (!q.lesson)
    return (
      <span className="column-label">
        <b>{q.topic ?? 'To be written'}</b>
      </span>
    )
  return (
    <span className="column-label">
      <b>{q.lesson.title}</b>
      <small>
        Lesson {lessonNumber(q.lesson.id)}
        {!open && q.state !== 'done' && (
          <>
            <LockIcon size={13} />
            <span className="hidden">locked</span>
          </>
        )}
      </small>
    </span>
  )
}

/** The column I'm on now. */
export function MyColumn({ size }: { size: Props['size'] }) {
  const { p } = useApp()
  if (p.rank === 'king') return <KingSquare />
  return <Column rank={p.rank} column={currentColumn(p)} size={size} />
}

/** King is open-ended, so there's nothing left to climb. */
const KingSquare = () => (
  <div className="column strip king-square">
    <Piece rank="king" size="100%" />
  </div>
)
