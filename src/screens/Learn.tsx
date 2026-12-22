/** The whole ladder, Pawn at the bottom and King at the top. */
import { useEffect, useRef } from 'react'
import { KING_US_CHESS_RATING, RANKS, type Rank } from '../config'
import { CATALOG, lessonEntry, writtenLessons } from '../content/catalog'
import { Column } from '../components/Column'
import { LockIcon } from '../components/icons'
import { Badge } from '../components/Piece'
import { Shell } from '../components/Shell'
import { currentColumn, nextLesson, nextRank, rankIndex } from '../lib/path'
import { useApp } from '../lib/store'

export function Learn() {
  const s = useApp()
  const mine = useRef<HTMLElement>(null)
  // The ladder is tall, so it opens where my piece stands.
  useEffect(() => {
    mine.current?.scrollIntoView({ block: 'end' })
  }, [])
  return (
    <Shell at="learn">
      <div className="ladder">
        {[...RANKS].reverse().map((r) => (
          <section
            key={r.id}
            ref={r.id === s.p.rank ? mine : undefined}
            className={`rung ${r.id === s.p.rank ? 'mine' : rankIndex(r.id) < rankIndex(s.p.rank) ? 'past' : 'ahead'}`}
            aria-label={r.name}
          >
            <header className="rung-head">
              <Badge rank={r.id} size={r.id === s.p.rank ? 56 : 44} dim={rankIndex(r.id) > rankIndex(s.p.rank)} />
              <div>
                <h2>{r.name}</h2>
                <p>{rangeOf(r)}</p>
              </div>
            </header>
            {r.columns === 1 && <Why rank={r} />}
            <Rungs rank={r} big={r.id === s.p.rank} />
            {r.columns > 1 && <Why rank={r} />}
          </section>
        ))}
      </div>
    </Shell>
  )
}

/**
 * What's next in my rank and why, close to where my piece stands: over a single column, and under
 * a rank with two or three, because the page opens at the bottom of those.
 */
function Why({ rank }: { rank: Rank }) {
  const s = useApp()
  if (rank.id !== s.p.rank) return null
  const next = nextLesson(s)
  const unwritten = rank.id !== 'pawn' && rank.id !== 'king' && !writtenLessons(rank.id).length
  return (
    <>
      {unwritten && (
        <p className="rung-why">
          These lessons aren’t written yet. Export your progress, then run <code>/next-lessons</code> in Claude Code to have the next seven written for you.
        </p>
      )}
      {next && (
        <p className="rung-why">
          Next: <b>{lessonEntry(next.id).title}</b>. {next.why}
        </p>
      )}
    </>
  )
}

const rangeOf = (r: Rank) => {
  if (r.id === 'king') return `A real ${KING_US_CHESS_RATING} US Chess rating`
  const top = nextRank(r.id)!.min - 1
  const lessons = r.columns * 7
  return `${r.min ? `${r.min} to ${top}` : `Under ${top + 1}`}, ${lessons} lessons`
}

function Rungs({ rank, big }: { rank: Rank; big: boolean }) {
  const { p } = useApp()
  const { columns, topics } = CATALOG[rank.id]
  if (topics)
    return (
      <ul className="topics">
        {topics.map((t) => (
          <li key={t}>
            <LockIcon size={15} />
            {t}
          </li>
        ))}
        {rank.id === 'king' && <li className="topics-note">Puzzles can’t earn this one. Enter your US Chess rating on the Progress tab when you get there.</li>}
      </ul>
    )
  return (
    <div className={big ? 'rung-columns big' : 'rung-columns'}>
      {columns
        .map((_, i) => (
          <div key={i} className={big && i === currentColumn(p) ? 'rung-column now' : 'rung-column'}>
            {columns.length > 1 && (
              <h3>
                Column {i + 1} of {columns.length}
              </h3>
            )}
            <Column rank={rank.id} column={i} size="named" />
          </div>
        ))
        .reverse()}
    </div>
  )
}
