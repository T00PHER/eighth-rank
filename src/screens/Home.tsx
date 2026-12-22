import type { ReactNode } from 'react'
import { MINUTES, OPPONENT, PRACTICE, REAL_GAME_URL } from '../config'
import { lessonEntry } from '../content/catalog'
import { MyColumn } from '../components/Column'
import { Face } from '../components/Face'
import { CheckIcon, FlameIcon, FreezeIcon, GearIcon, OutIcon } from '../components/icons'
import { Badge } from '../components/Piece'
import { Shell } from '../components/Shell'
import { exportDue } from '../lib/backup'
import { dayOf, sayDay } from '../lib/dates'
import { levelNow } from '../lib/game'
import { isOpen, STAGES } from '../lib/gate'
import { columnSquares, currentColumn, dueReviews, examMark, lessonNumber, lessonsDone, nextLesson, nextRank, rankInfo, skillName } from '../lib/path'
import { peekLesson, type State, type Today } from '../lib/progress'
import { lastTen, practiceSkills, results } from '../lib/sets'
import { change, useApp } from '../lib/store'
import { streakNow } from '../lib/streak'
import { todayDoor, todayText } from '../lib/today'
import { go } from '../router'
import { gameLabel, openGame, record } from './PlayTab'

export function Home() {
  const s = useApp()
  const { p } = s
  const now = new Date()
  const streak = streakNow(p.streak, dayOf(now))
  const due = exportDue(p, now)
  return (
    <Shell at="home">
      <header className="home-top">
        <span className="home-rank">
          <Badge rank={p.rank} size={38} />
          <b>{rankInfo(p.rank).name}</b>
        </span>
        <h1 className="wordmark">Eighth Rank</h1>
        <span className="home-right">
          <span className="home-streak" title={`${streak.count}-day streak`}>
            <FlameIcon /> <b className="num">{streak.count}</b>
            {streak.freezes > 0 && (
              <span className="freezes" aria-label={`${streak.freezes} freezes`}>
                {Array.from({ length: streak.freezes }, (_, i) => (
                  <FreezeIcon key={i} size={13} />
                ))}
              </span>
            )}
          </span>
          <button className="icon-btn phone-only" aria-label="Settings" onClick={() => go({ to: 'about' })}>
            <GearIcon />
          </button>
        </span>
      </header>

      {streak.endsTonight && (
        <p className="notice">
          <span className="needs">Tonight</span> One finished stage today keeps your {streak.count}-day streak.
        </p>
      )}
      {due !== null && p.placedAt && (
        <p className="notice">
          <span>
            {p.lastExportAt ? `Your last backup was ${due} days ago.` : `You have ${due} days of progress and no backup.`}{' '}
            <button className="link" onClick={() => go({ to: 'about' })}>
              Export a copy
            </button>
          </span>
        </p>
      )}

      <div className="cards">
        <PathCard s={s} />
        {p.placedAt && p.today && <TodayCard s={s} today={p.today} />}
        {p.placedAt && <RivalCard s={s} />}
        {isOpen(s, { to: 'weak' }) && <PuzzleCard s={s} />}
      </div>

      {p.placedAt && (
        <>
          <dl className="tiles">
            <Tile label="Rating" value={Math.round(p.ratings.overall.r)} />
            <Tile label="Lessons" value={lessonsDone(p)} />
            <Tile label="Solved" value={s.attempts.filter((a) => a.right).length} />
            <Tile label="To review" value={dueReviews(s).length} />
          </dl>
          <Sessions s={s} />
        </>
      )}
    </Shell>
  )
}

const Tile = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="tile">
    <dd>{value}</dd>
    <dt>{label}</dt>
  </div>
)

export const Bar = ({ value, label }: { value: number; label: string }) => (
  <span className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <i style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
  </span>
)

const STAGE_NAMES = { reading: 'Reading', questions: 'Questions', guided: 'Guided lesson', practice: 'Practice' }

/** My column, with what stands between my piece and the next square. */
function PathCard({ s }: { s: State }) {
  const { p } = s
  const next = p.placedAt ? nextLesson(s) : null
  const up = nextRank(p.rank)
  let head = 'Find your square'
  let small = 'Placement test'
  let text = '24 puzzles, no clock. The result decides where your piece starts.'
  let value = p.placement ? p.placement.answers.length / p.placement.plan.length : 0
  let button = p.placement ? 'Continue the test' : 'Start the test'
  let press = () => go(p.install === 'todo' ? { to: 'install' } : { to: 'placement' })

  if (p.placedAt && next) {
    const { title } = lessonEntry(next.id)
    const done = stagesDone(s, next.id)
    const at = STAGES[Math.min(done, 3)]
    head = title
    small = `Lesson ${lessonNumber(next.id)}`
    text = `${STAGE_NAMES[at]}, stage ${Math.min(done, 3) + 1} of 4`
    value = (done + (at === 'practice' ? practiceShare(s, next.id) : 0)) / 4
    button = 'Open the lesson'
    press = () => go({ to: 'lesson', id: next.id, stage: at })
  } else if (p.placedAt) {
    const open = isOpen(s, { to: 'exam', rank: p.rank })
    const left = up ? Math.ceil(examMark(p.rank) - p.ratings.overall.r) : 0
    small = p.rank === 'king' ? 'King' : 'Promotion exam'
    if (p.rank === 'king') {
      head = 'You made it'
      text = 'There’s no square above this one.'
      value = 1
      button = 'See the ladder'
      press = () => go({ to: 'learn' })
    } else if (open) {
      head = `Become a ${up!.name}`
      text = 'Five questions and ten puzzles.'
      value = 1
      button = 'Open the exam'
      press = () => go({ to: 'exam', rank: p.rank })
    } else {
      head = left > 0 ? `${left} points to go` : 'Keep climbing'
      text = `The exam opens at ${examMark(p.rank)}. Puzzles in your weakest skills get you there.`
      value = p.ratings.overall.r / examMark(p.rank)
      button = 'Solve 10 puzzles'
      press = () => go({ to: 'weak' })
    }
  }
  const exam = !next && p.placedAt && isOpen(s, { to: 'exam', rank: p.rank })
  const squares = p.rank === 'king' ? [] : columnSquares(s, p.rank, currentColumn(p))
  const left = squares.filter((q) => q.state !== 'done').length - 1
  return (
    <section className="card path-card" aria-label="My column">
      <MyColumn size="strip" />
      <div className="card-body">
        <p className="card-small">
          {small}
          {exam && <span className="needs">Open</span>}
        </p>
        <h2>{head}</h2>
        <p className="card-text">{text}</p>
        <div className="card-foot">
          {p.placedAt && left > 0 && up && (
            <p className="card-small">
              {left} square{left === 1 ? '' : 's'} to {up.name}
            </p>
          )}
          <Bar value={value} label={`${head}: how far along`} />
          <button className="btn small quiet" onClick={press}>
            {button}
          </button>
        </div>
      </div>
    </section>
  )
}

const stagesDone = (s: State, id: string) => {
  const l = peekLesson(s.p, id)
  return !l.readingDoneAt ? 0 : !l.passedAt ? 1 : !l.guidedDoneAt ? 2 : l.doneAt ? 4 : 3
}

const practiceShare = (s: State, id: string) => {
  const set = s.p.sets[`practice:${id}`]
  return set ? Math.min(lastTen(set) / PRACTICE.needed, results(set).length / PRACTICE.setSize, 0.95) : 0
}

function TodayCard({ s, today }: { s: State; today: Today }) {
  const minutes = today.plan.reduce((n, t) => n + t.minutes, 0)
  const isDone = (t: Today['plan'][number]) => today.done.includes(t.id)
  const done = today.plan.filter(isDone).length
  return (
    <section className="card today-card" aria-label="Today">
      <div className="card-body">
        <p className="card-small">Today, about {minutes} minutes</p>
        <ul className="today-list">
          {today.plan.map((t) => {
            const game = t.kind === 'game'
            const door = todayDoor(s, t)
            const open = game || isOpen(s, door)
            return (
              <li key={t.id} className={isDone(t) ? 'did' : ''}>
                <button
                  disabled={!game && (isDone(t) || !open)}
                  aria-pressed={game ? isDone(t) : undefined}
                  onClick={() =>
                    game
                      ? change((x) => {
                          const { done: ids } = x.p.today!
                          x.p.today!.done = ids.includes('game') ? ids.filter((i) => i !== 'game') : [...ids, 'game']
                        })
                      : go(door)
                  }
                >
                  <span className="today-tick">{isDone(t) && <CheckIcon size={15} />}</span>
                  <span>
                    {todayText(t, s)}
                    {game && <small>{isDone(t) ? 'Played' : 'Tick it once you’ve played'}</small>}
                  </span>
                  <span className="num today-min">{t.minutes} min</span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="card-foot">
          <Bar value={done / today.plan.length} label="Done today" />
          <a className="btn small quiet" href={REAL_GAME_URL} target="_blank" rel="noreferrer">
            Play on chess.com <OutIcon size={18} />
          </a>
        </div>
      </div>
    </section>
  )
}

/** Otto, one tap away. */
function RivalCard({ s }: { s: State }) {
  const { p } = s
  const { text, share } = record(p.games)
  return (
    <section className="card" aria-label="Your opponent">
      <div className="card-body">
        <div className="rival-head">
          <div>
            <p className="card-small">Your opponent</p>
            <h2>{OPPONENT.name}</h2>
          </div>
          <Face size={64} />
        </div>
        <p className="card-text">Plays like a Lichess player rated about {levelNow(p)}. The level follows your results.</p>
        <div className="card-foot">
          <p className="card-small">{text}</p>
          <Bar value={share} label="Your share of the last games" />
          <button className="btn small quiet" onClick={openGame}>
            {gameLabel(p)}
          </button>
        </div>
      </div>
    </section>
  )
}

function PuzzleCard({ s }: { s: State }) {
  const [skill] = practiceSkills(s)
  if (!skill) return null
  const { r } = s.p.ratings.skills[skill]
  const mark = Math.min(examMark(s.p.rank), 2400)
  return (
    <section className="card" aria-label="Weakest skill">
      <div className="card-body">
        <p className="card-small">Your weakest open skill</p>
        <h2>{skillName(skill)}</h2>
        <p className="card-text">
          Rated {Math.round(r)}. {nextRank(s.p.rank) ? `The ${nextRank(s.p.rank)!.name} mark is ${mark}.` : ''} Ten puzzles take about {MINUTES.practice} minutes.
        </p>
        <div className="card-foot">
          <Bar value={r / mark} label={`${skillName(skill)} toward ${mark}`} />
          <button className="btn small quiet" onClick={() => go({ to: 'weak' })}>
            {s.p.sets.weak ? 'Back to the puzzles' : 'Solve 10 puzzles'}
          </button>
        </div>
      </div>
    </section>
  )
}

function Sessions({ s }: { s: State }) {
  const today = dayOf(new Date())
  const list = s.p.sessions.slice(-6).reverse()
  if (!list.length) return null
  return (
    <section className="sessions">
      <h2>Recent sessions</h2>
      <ul>
        {list.map((x) => (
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

