import { useState } from 'react'
import { KING_US_CHESS_RATING, RANKS, SKILLS } from '../config'
import { writtenLessons } from '../content/catalog'
import { CheckIcon } from '../components/icons'
import { Badge } from '../components/Piece'
import { RatingChart } from '../components/RatingChart'
import { Shell } from '../components/Shell'
import { dayOf, sayDay } from '../lib/dates'
import { enterUsChess, examMark, nextRank, rankIndex } from '../lib/path'
import { peekLesson, type State } from '../lib/progress'
import { change, useApp } from '../lib/store'
import { go } from '../router'

export function ProgressTab() {
  const s = useApp()
  const { p } = s
  const mark = examMark(p.rank)
  const next = nextRank(p.rank)
  const solved = s.attempts.filter((a) => a.where !== 'placement')
  const right = solved.filter((a) => a.right).length
  return (
    <Shell at="progress" title="Progress">
      <div className="stats">
        <section className="card flat" aria-label="Rating">
          <div className="hero">
            <p className="hero-number">{Math.round(p.ratings.overall.r)}</p>
            <p className="hero-text">
              Your rating here, on Lichess’s puzzle scale. It isn’t a chess.com rating.
              {next && p.rank !== 'queen' && (
                <>
                  {' '}
                  The {next.name} mark is {mark}.
                </>
              )}
            </p>
          </div>
          {p.ratingLog.length > 0 && <RatingChart log={p.ratingLog} mark={mark} markName={next?.name ?? ''} />}
        </section>

        <section className="card flat" aria-label="Skills">
          <h2>Skills</h2>
          {p.ratings.early && <p className="card-text">Early estimates from the placement test. They settle as you solve puzzles.</p>}
          <SkillBars values={Object.fromEntries(SKILLS.map((k) => [k.id, p.ratings.skills[k.id].r]))} mark={next && p.rank !== 'queen' ? { at: mark, name: next.name } : undefined} />
        </section>

        {p.sessions.length > 0 && <Sessions s={s} />}

        <section className="card flat" aria-label="Lessons finished">
          <h2>Lessons finished</h2>
          <ul className="finished">
            {writtenLessons().map((l) => {
              const mine = peekLesson(p, l.id)
              return (
                <li key={l.id} className={mine.doneAt ? 'did' : ''}>
                  <span className="today-tick">{mine.doneAt && <CheckIcon size={15} />}</span>
                  {l.title}
                  {!mine.doneAt && mine.testedOutAt && <small>Skipped by test</small>}
                </li>
              )
            })}
          </ul>
          <dl className="facts">
            <div>
              <dt>Puzzles and drills tried</dt>
              <dd className="num">{solved.length}</dd>
            </div>
            <div>
              <dt>Right on the first try</dt>
              <dd className="num">{solved.length ? `${Math.round((100 * right) / solved.length)}%` : 'None yet'}</dd>
            </div>
            <div>
              <dt>Longest streak</dt>
              <dd className="num">
                {p.streak.best} day{p.streak.best === 1 ? '' : 's'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="card flat" aria-label="The ladder">
          <h2>From Pawn to King</h2>
          <ol className="steps">
            {[...RANKS].reverse().map((r) => (
              <li key={r.id} className={r.id === p.rank ? 'mine' : ''}>
                <Badge rank={r.id} size={38} dim={rankIndex(r.id) > rankIndex(p.rank)} />
                <b>{r.name}</b>
                <span className="num">{r.id === 'king' ? `US Chess ${KING_US_CHESS_RATING}` : r.min ? `from ${r.min}` : 'start'}</span>
              </li>
            ))}
          </ol>
          <UsChess s={s} />
        </section>
      </div>
    </Shell>
  )
}

function Sessions({ s }: { s: State }) {
  const today = dayOf(new Date())
  return (
    <section className="card flat sessions" aria-label="Recent sessions">
      <h2>Recent sessions</h2>
      <ul>
        {s.p.sessions
          .slice(-6)
          .reverse()
          .map((x) => (
            <li key={x.at + x.title}>
              <span>
                <b>{x.title}</b>
                <small>{sayDay(x.day, today)}</small>
              </span>
              <span className="session-score num">
                <b>{Math.round((100 * x.right) / Math.max(1, x.total))}%</b>
                <small>
                  {x.right} of {x.total}
                </small>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}

/** One bar per skill, all in one color and from zero, with a tick at the next rank's mark. */
export function SkillBars({ values, mark }: { values: Record<string, number>; mark?: { at: number; name: string } }) {
  const top = Math.max(...Object.values(values), mark?.at ?? 0) * 1.12
  return (
    <ul className="skill-bars" style={{ '--mark': mark ? `${(100 * mark.at) / top}%` : undefined } as never}>
      {SKILLS.map((k) => (
        <li key={k.id} title={k.covers}>
          <span className="skill-name">
            {k.name}
            <b className="num">{Math.round(values[k.id])}</b>
          </span>
          <span className="skill-track">
            <i style={{ width: `${(100 * values[k.id]) / top}%` }} />
            {mark && <span className="skill-mark" />}
          </span>
        </li>
      ))}
      {mark && (
        <li className="skill-key" aria-hidden="true">
          {mark.name} mark, {mark.at}
        </li>
      )}
    </ul>
  )
}

function UsChess({ s }: { s: State }) {
  const { usChess } = s.p
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(usChess ? String(usChess) : '')
  const value = Number(text)
  const ok = /^\d{3,4}$/.test(text) && value >= 100 && value <= 3000
  return (
    <div className="us-chess">
      <p className="card-text">
        King needs a real {KING_US_CHESS_RATING} US Chess rating, the mark for National Master. Puzzles alone can’t earn it.
        {usChess !== null && ` You entered ${usChess}.`}
      </p>
      {!open ? (
        <button className="link" onClick={() => setOpen(true)}>
          {usChess === null ? 'Enter my US Chess rating' : 'Change it'}
        </button>
      ) : (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!ok) return
            change((x) => enterUsChess(x, value))
            setOpen(false)
            if (value >= KING_US_CHESS_RATING && s.p.rank !== 'king') go({ to: 'promotion' })
          }}
        >
          <label>
            <span className="hidden">US Chess rating</span>
            <input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Rating" autoFocus />
          </label>
          <button className="btn small" disabled={!ok}>
            Save
          </button>
        </form>
      )}
    </div>
  )
}

