/** Home: the next thing to do, where my piece stands, and a picture that leads to each other tab. */
import { useContext, type ReactNode } from 'react'
import { OPPONENT, RANKS, REAL_GAME_URL, type RankId } from '../config'
import { lessonEntry } from '../content/catalog'
import { LESSON_PICTURES, PUZZLES_PICTURE } from '../content/pictures'
import { Climb } from '../components/Climb'
import { Column } from '../components/Column'
import { Face } from '../components/Face'
import { AimIcon, AskIcon, CheckIcon, CoachIcon, FlameIcon, FreezeIcon, GearIcon, LockIcon, MoreIcon, OutIcon, ReadIcon } from '../components/icons'
import { Picture } from '../components/Picture'
import { Badge, Piece } from '../components/Piece'
import { LockedNote, Shell } from '../components/Shell'
import { exportDue } from '../lib/backup'
import { dayOf } from '../lib/dates'
import { owedSkill } from '../lib/exam'
import { piecesAfter } from '../lib/game'
import { currentStage, isOpen, STAGES, type Door } from '../lib/gate'
import { columnSquares, currentColumn, dueReviews, examMark, lessonNumber, nextRank, rankIndex, rankInfo, refresherDue, skillName } from '../lib/path'
import { PLACEMENT_COUNT } from '../lib/placement'
import type { State, Today } from '../lib/progress'
import { practiceSkills } from '../lib/sets'
import { change, useApp } from '../lib/store'
import { streakNow } from '../lib/streak'
import { nextUp, todayDoor } from '../lib/today'
import { lessonView, reviewView, skillView } from '../lib/views'
import { go } from '../router'
import { openGame, recordShort } from './PlayTab'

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
                  <FreezeIcon key={i} size={17} />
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

      <div className="home">
        {p.placedAt && !p.placement ? <TodayCard s={s} /> : <TestCard s={s} />}
        {!p.placedAt && (
          <h2 className="home-later">
            <LockIcon size={17} /> Opens after the test
          </h2>
        )}
        <PathCard s={s} />
        <DoorCard to={{ to: 'puzzles' }} name="Puzzles" text={puzzlesText(s)}>
          <Picture view={PUZZLES_PICTURE} />
        </DoorCard>
        <OttoCard s={s} />
        <RatingCard s={s} />
      </div>
    </Shell>
  )
}

// ---------- What's next ----------

/** Before I'm placed: the 24 puzzles as three rows of a board, with my piece on the one I'm at. */
function TestCard({ s }: { s: State }) {
  const { placement: pl, rank } = s.p
  const up = nextUp(s)
  const total = pl?.plan.length ?? PLACEMENT_COUNT
  const answers = pl?.answers ?? []
  const at = answers.length
  const [head, text] =
    pl?.phase === 'result'
      ? ['Your result is ready', 'See where your piece starts.']
      : pl?.phase === 'check'
        ? ['Almost there', 'A few questions from the lessons you’d skip.']
        : pl?.phase === 'test' && at < total
          ? [`Puzzle ${at + 1} of ${total}`, 'The result decides where your piece starts.']
          : ['Find your square', `${total} puzzles, no clock. The result decides where your piece starts.`]
  return (
    <button className="card test-card" onClick={() => go(up.door)}>
      <span className="test-board">
        {Array.from({ length: total }, (_, i) => {
          const light = (Math.floor(i / 8) + i) % 2 === 0
          const state = i < at ? 'done' : i === at ? 'here' : 'ahead'
          return (
            <span key={i} className={`cell ${light ? 'light' : 'dark'} ${state}`}>
              {answers[i]?.right && <CheckIcon size={20} />}
              {i === at && <Piece rank={rank} size="82%" tone={light ? 'forest' : 'white'} />}
            </span>
          )
        })}
      </span>
      <span className="card-body">
        <small>Placement test</small>
        <b>{head}</b>
        <span>{text}</span>
      </span>
    </button>
  )
}

type Lead = { small: string; needs?: string; head: string; text?: string; picture: ReactNode; lesson?: string }

const Tile = ({ rank }: { rank: RankId }) => (
  <span className="picture tile">
    <Piece rank={rank} size="86%" tone="forest" />
  </span>
)

/** The picture and words for whatever the big button does. */
function leadOf(s: State, door: Door): Lead {
  const { p } = s
  const up = nextRank(p.rank)
  switch (door.to) {
    case 'lesson':
      return { small: `Lesson ${lessonNumber(door.id)}`, head: lessonEntry(door.id).title, picture: <Picture view={lessonView(door.id)} />, lesson: door.id }
    case 'review':
      return { small: 'Review', head: 'Puzzles you missed', text: 'Each one comes back until you know it.', picture: <Picture view={reviewView(s) ?? LESSON_PICTURES.p2} /> }
    case 'retry':
      return { small: 'Before the next exam', head: skillName(door.skill), text: 'The exam showed this needs work.', picture: <Picture view={skillView(s, door.skill)} /> }
    case 'exam':
      return { small: 'Promotion exam', needs: 'Open', head: `Become a ${up!.name}`, text: 'Five questions and ten puzzles.', picture: <Tile rank={up!.id} /> }
    case 'promotion':
      return { small: 'You passed', head: `You’re a ${rankInfo(p.promotion ?? p.rank).name}`, picture: <Tile rank={p.promotion ?? p.rank} /> }
    case 'refresher': {
      const lesson = p.refresher?.lesson ?? refresherDue(s)?.lesson ?? 'p1'
      return { small: 'Refresher', head: lessonEntry(lesson).title, text: 'Your last puzzles say it’s worth another look.', picture: <Picture view={lessonView(lesson)} /> }
    }
    case 'checkpoint':
      return { small: 'Checkpoint', head: 'Ten puzzles', text: 'Everything from this column, mixed.', picture: <Tile rank={p.rank} /> }
    default: {
      const [first, second] = practiceSkills(s)
      const head = !first ? 'Ten puzzles' : second ? `${skillName(first)} and ${skillName(second).toLowerCase()}` : skillName(first)
      return { small: 'Your weakest skills', head, text: 'Ten puzzles at your level.', picture: <Picture view={first ? skillView(s, first) : LESSON_PICTURES.p2} /> }
    }
  }
}

const STEPS = { reading: { name: 'Read', Icon: ReadIcon }, questions: { name: 'Questions', Icon: AskIcon }, guided: { name: 'Guided', Icon: CoachIcon }, practice: { name: 'Practice', Icon: AimIcon } }

/** The four stages of a lesson: ticked, the one I'm at, and the ones ahead. */
function Stages({ s, id }: { s: State; id: string }) {
  const at = STAGES.indexOf(currentStage(s, id))
  return (
    <span className="stage-steps">
      {STAGES.map((stage, i) => {
        const { name, Icon } = STEPS[stage]
        return (
          <span key={stage} className={i < at ? 'done' : i === at ? 'here' : 'ahead'}>
            <i>{i < at ? <CheckIcon size={16} /> : <Icon size={17} />}</i>
            {name}
          </span>
        )
      })}
    </span>
  )
}

type Planned = Today['plan'][number]

/** Today's plan, with the stages of one lesson together on one line. */
function linesOf(s: State, plan: Planned[]) {
  const lines: { door: Door; items: Planned[] }[] = []
  for (const t of plan.filter((t) => t.kind !== 'game')) {
    const door = todayDoor(s, t)
    const line = lines.find((l) => sameThing(l.door, door))
    if (line) line.items.push(t)
    else lines.push({ door, items: [t] })
  }
  return lines
}

const sameThing = (a: Door, b: Door) => a.to === b.to && (a.to !== 'lesson' || a.id === (b as typeof a).id)

/** The next step in a picture, then whatever else is planned for today. */
function TodayCard({ s }: { s: State }) {
  const up = nextUp(s)
  const lead = leadOf(s, up.door)
  const { plan, done } = s.p.today ?? { plan: [] as Planned[], done: [] as string[] }
  const isDone = (t: Planned) => done.includes(t.id)
  const minutes = (list: Planned[]) => list.filter((t) => !isDone(t)).reduce((n, t) => n + t.minutes, 0)
  const game = plan.find((t) => t.kind === 'game')
  const lines = linesOf(s, plan).filter((l) => !sameThing(l.door, up.door))
  return (
    <section className="card today-card" aria-label="Today">
      <header className="card-line">
        <h2>Today</h2>
        <span className="today-squares" role="img" aria-label={`${plan.filter(isDone).length} of ${plan.length} done`}>
          {plan.map((t) => (
            <i key={t.id} className={isDone(t) ? 'done' : ''} />
          ))}
        </span>
        {plan.length > 0 && <small>{minutes(plan) ? `about ${minutes(plan)} min` : 'All done'}</small>}
      </header>
      <button className="lead" onClick={() => go(up.door)}>
        {lead.picture}
        <span className="lead-text">
          <small>
            {lead.small}
            {lead.needs && <span className="needs">{lead.needs}</span>}
          </small>
          <b>{lead.head}</b>
          {lead.text && <span>{lead.text}</span>}
          {lead.lesson && <Stages s={s} id={lead.lesson} />}
        </span>
      </button>
      <ul className="today-list">
        {lines.map(({ door, items }) => {
          const { picture, small, head } = leadOf(s, door)
          const did = items.every(isDone)
          return (
            <li key={items[0].id} className={did ? 'did' : ''}>
              <button disabled={did || !isOpen(s, door)} onClick={() => go(door)}>
                {picture}
                <span>
                  {head}
                  <small>{small}</small>
                </span>
                {did ? <Tick on /> : <span className="num today-min">{minutes(items)} min</span>}
              </button>
            </li>
          )
        })}
        {game && (
          <li className={isDone(game) ? 'did' : ''}>
            <RealGame done={isDone(game)} />
          </li>
        )}
      </ul>
    </section>
  )
}

const Tick = ({ on }: { on: boolean }) => <span className="today-tick">{on && <CheckIcon size={15} />}</span>

/** The app can't see my games on chess.com, so I tick this one myself. */
function RealGame({ done }: { done: boolean }) {
  const toggle = () =>
    change((x) => {
      const today = x.p.today!
      today.done = today.done.includes('game') ? today.done.filter((i) => i !== 'game') : [...today.done, 'game']
    })
  return (
    <>
      <button aria-pressed={done} onClick={toggle}>
        <Tick on={done} />
        <span>
          Play a real game, 10 minutes or longer
          <small>{done ? 'Played' : 'Tick it once you’ve played'}</small>
        </span>
      </button>
      <a className="today-out" href={REAL_GAME_URL} target="_blank" rel="noreferrer" aria-label="Play on chess.com">
        <OutIcon size={20} />
      </a>
    </>
  )
}

// ---------- The other tabs, as pictures ----------

/** A whole card that leads somewhere. While it's locked, a tap says when it opens. */
function LinkCard({ to, className, press, children }: { to: Door; className: string; press?: () => void; children: ReactNode }) {
  const open = isOpen(useApp(), to)
  const locked = useContext(LockedNote)
  return (
    <button className={`card ${className}`} aria-disabled={!open || undefined} onClick={open ? (press ?? (() => go(to))) : locked}>
      {children}
    </button>
  )
}

const DoorCard = ({ to, name, text, press, children }: { to: Door; name: string; text: string; press?: () => void; children: ReactNode }) => (
  <LinkCard to={to} press={press} className="door-card">
    {children}
    <span className="card-body">
      <b>{name}</b>
      <small>{text}</small>
    </span>
  </LinkCard>
)

/** The six ranks side by side, lit up to this one. */
const Ladder = ({ top }: { top: RankId }) => (
  <span className="rank-row">
    {RANKS.map((r) => (
      <Badge key={r.id} rank={r.id} size={42} dim={rankIndex(r.id) > rankIndex(top)} />
    ))}
  </span>
)

/** My column lying down: from my square to the next rank. */
function PathCard({ s }: { s: State }) {
  const { p } = s
  // The badge stands on the exam itself once that's next, and here while something else is.
  const waits = examOpen(s) && nextUp(s).door.to !== 'exam'
  return (
    <LinkCard to={{ to: 'learn' }} className="path-card">
      <span className="card-line">
        <b>Learn</b>
        <small>{waits ? 'Promotion exam' : pathText(s)}</small>
        {waits && <span className="needs">Open</span>}
        <MoreIcon size={18} />
      </span>
      <span aria-hidden="true">
        {nextRank(p.rank) ? <Column rank={p.rank} column={currentColumn(p)} size="path" /> : <Ladder top="king" />}
      </span>
    </LinkCard>
  )
}

/** Open, and nothing left to practice first. It stays open when the rating dips again. */
const examOpen = (s: State) => isOpen(s, { to: 'exam', rank: s.p.rank }) && !owedSkill(s, s.p.rank)

/** How far it is to the next rank. */
function pathText(s: State) {
  const { p } = s
  const up = nextRank(p.rank)
  if (!p.placedAt) return 'Seven lessons and an exam'
  if (!up) return 'There’s no square above this one'
  if (examOpen(s)) return 'The exam is open'
  if (owedSkill(s, p.rank)) return 'Practice, then the exam again'
  const squares = columnSquares(s, p.rank, currentColumn(p))
  const left = squares.filter((q) => q.state !== 'done').length - 1
  const top = squares[7].top
  if (left > 0) return `${left} square${left === 1 ? '' : 's'} to ${top === 'checkpoint' ? 'the checkpoint' : up.name}`
  if (top === 'king') return 'King needs a real US Chess rating'
  const points = Math.ceil(examMark(p.rank) - p.ratings.overall.r)
  return top === 'exam' && points > 0 ? `The exam opens at ${examMark(p.rank)}: ${points} to go` : 'The last square'
}

function puzzlesText(s: State) {
  const due = dueReviews(s).length
  const solved = s.attempts.filter((a) => a.right && a.where !== 'placement').length
  return due ? `${due} to review` : solved ? `${solved} solved` : 'Picked for your level'
}

function OttoCard({ s }: { s: State }) {
  const { game, games } = s.p
  const playing = !!game && !game.over
  return (
    <DoorCard to={{ to: 'play' }} name={`Play ${OPPONENT.name}`} text={playing ? 'Back to your game' : games.length ? recordShort(games) : 'He plays at your level'} press={playing ? openGame : undefined}>
      <span className="picture otto">
        <Face size={playing ? 68 : 80} />
        {playing && <Picture view={{ fen: piecesAfter(game.moves), side: game.side }} />}
      </span>
    </DoorCard>
  )
}

function RatingCard({ s }: { s: State }) {
  const { p } = s
  const up = nextRank(p.rank)
  const mark = up && p.rank !== 'queen' ? { at: examMark(p.rank), name: up.name } : undefined
  const left = mark && !examOpen(s) ? Math.ceil(mark.at - p.ratings.overall.r) : 0
  return (
    <LinkCard to={{ to: 'progress' }} className="rating-card">
      <span className="card-line">
        <b>Progress</b>
        <small>{!p.placedAt ? 'From Pawn to King' : left > 0 ? `${left} point${left === 1 ? '' : 's'} to ${mark!.name}` : 'Your rating, day by day'}</small>
        <MoreIcon size={18} />
      </span>
      {p.placedAt ? (
        <Climb log={p.ratingLog} now={Math.round(p.ratings.overall.r)} mark={mark} />
      ) : (
        <Ladder top="pawn" />
      )}
    </LinkCard>
  )
}
