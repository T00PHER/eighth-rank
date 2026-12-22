/** The placement test: a rating to start from, 24 puzzles, a few check questions, and the result. */
import { useCallback, useEffect, useState } from 'react'
import { PLACEMENT, type RankId } from '../config'
import { lessonEntry } from '../content/catalog'
import { loadLesson } from '../content/load'
import { useAsync } from '../components/hooks'
import { TopBar } from '../components/Play'
import { Badge } from '../components/Piece'
import { PuzzlePlayer, type Runner } from '../components/players'
import { QuestionView } from '../components/QuestionView'
import { Wait } from '../components/Wait'
import { nextLesson, rankForChesscom, rankIndex, rankInfo } from '../lib/path'
import {
  answerCheck,
  answerPuzzle,
  checkQuestion,
  drawCheck,
  estimateNow,
  PLACEMENT_COUNT,
  scoreTest,
  settle,
  skippedLessons,
  startPlacement,
  testDone,
} from '../lib/placement'
import { freshRun, type Placement } from '../lib/progress'
import { puzzles } from '../lib/puzzles'
import { findQuestion } from '../lib/questions'
import { change, getState, useApp } from '../lib/store'
import { triedIds } from '../lib/sets'
import { go } from '../router'
import { Page } from './Page'
import { SkillBars } from './ProgressTab'

const home = () => go({ to: 'home' })
const title = 'Placement test'

export function PlacementScreen() {
  const s = useApp()
  const pl = s.p.placement
  useEffect(() => {
    if (!pl) change((x, now) => startPlacement(x.p, now))
  }, [!pl])
  if (!pl) return <div className="sheet" />
  switch (pl.phase) {
    case 'rating':
      return <AskRating pl={pl} />
    case 'intro':
      return (
        <Page title="24 puzzles, no clock" onClose={home} action={{ label: 'Start', press: () => change((x) => void (x.p.placement!.phase = 'test')) }}>
          <ul className="plain">
            <li>
              <b>Expect to miss half or more.</b> Each puzzle is picked to match the level you’ve shown so far, so a miss is normal.
            </li>
            <li>After each puzzle you’ll see if you were right, and the answer if you weren’t. Some take two or three moves.</li>
            <li>
              No idea? Press <b>I don’t know</b>. It counts as a miss and saves you a guess.
            </li>
            <li>Every answer is saved, so you can stop and come back.</li>
          </ul>
        </Page>
      )
    case 'test':
      return <Test pl={pl} />
    case 'check':
      return <Check pl={pl} />
    case 'result':
      return <Result pl={pl} />
  }
}

function AskRating({ pl }: { pl: Placement }) {
  const [text, setText] = useState(pl.chesscom === null ? '' : String(pl.chesscom))
  const value = Number(text)
  const ok = text === '' || (value >= 100 && value <= 3500)
  const start = () =>
    change((x) => {
      x.p.placement!.chesscom = text === '' ? null : value
      x.p.placement!.phase = 'intro'
    })
  return (
    <Page title="What’s your chess.com rapid rating?" onClose={home} action={{ label: text ? 'Continue' : 'Continue without one', press: start, disabled: !ok }}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) start()
        }}
      >
        <label className="big-field">
          <span className="hidden">chess.com rapid rating</span>
          <input inputMode="numeric" enterKeyHint="go" value={text} placeholder="800" onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        </label>
      </form>
      <p>
        It only sets a ceiling. Puzzle ratings run higher than chess.com’s at the start, so you’re never placed more than one rank above what this number suggests.
      </p>
      <p>Leave it blank if you’d rather not say.</p>
    </Page>
  )
}

function Test({ pl }: { pl: Placement }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** After each puzzle: the next one, and after the last the questions from lessons I'd skip, or the result. */
  const goOn = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const s = getState()
      const live = s.p.placement!
      if (!testDone(live)) {
        const item = await puzzles.forPlacement(live.plan[live.answers.length], estimateNow(live).mean, triedIds(s), Math.random)
        change((x) => {
          const mine = x.p.placement
          if (mine?.answers.length === live.answers.length && mine.current?.run.phase !== 'ask') mine.current = { item, run: freshRun() }
        })
        return
      }
      const { rank } = scoreTest(live)
      const skipped = await Promise.all(skippedLessons(s.p, rankIndex(rank) > rankIndex(s.p.rank) ? rank : s.p.rank).map(loadLesson))
      change((x, now) => {
        const mine = x.p.placement
        if (mine?.phase !== 'test') return
        mine.current = undefined
        if (skipped.length) drawCheck(x, skipped.map((l) => l.lesson))
        else settle(x, now)
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [])
  const empty = !pl.current
  useEffect(() => {
    if (empty) void goOn()
  }, [empty, goOn])

  // Until I've had my try, the puzzle on the board isn't among the answers yet.
  const n = Math.min(pl.answers.length + (empty || pl.current!.run.phase === 'ask' ? 1 : 0), PLACEMENT_COUNT)
  const top = (
    <TopBar title={title} count={`${n}/${PLACEMENT_COUNT}`} onClose={home}>
      <span className="bar thin" role="progressbar" aria-label="Puzzles done" aria-valuemin={0} aria-valuemax={PLACEMENT_COUNT} aria-valuenow={pl.answers.length}>
        <i style={{ width: `${(100 * pl.answers.length) / PLACEMENT_COUNT}%` }} />
      </span>
    </TopBar>
  )
  if (error) return <Wait top={top} text={`${error}. Check that you’re online for the first load, then try again.`} action={{ label: 'Try again', press: goOn }} />
  if (!pl.current) return <Wait top={top} text={testDone(pl) ? 'Working out your result' : 'Picking the next puzzle'} />
  const { item, run } = pl.current
  const runner: Runner = {
    run,
    top,
    oneTry: true,
    canPass: true,
    next: { label: testDone(pl) ? 'Finish the puzzles' : 'Next puzzle', press: goOn, disabled: busy },
    save: (edit, right) =>
      change((x, now) => {
        const live = x.p.placement?.current
        if (live?.item.id !== item.id || live.run.phase !== 'ask') return
        edit(live.run)
        if (right !== undefined) answerPuzzle(x, item, right, now)
      }),
  }
  return <PuzzlePlayer key={item.id} item={item} runner={runner} />
}

function Check({ pl }: { pl: Placement }) {
  const at = checkQuestion(pl)
  const all = pl.check!.length
  const n = at ? pl.check!.indexOf(at) + 1 : all
  const loaded = useAsync(at?.lesson ?? null, () => loadLesson(at!.lesson))
  useEffect(() => {
    if (!at) change((x, now) => settle(x, now))
  }, [!at])
  const top = <TopBar title="Lessons you’d skip" count={`${n}/${all}`} onClose={home} />
  const found = at && loaded.value && findQuestion(loaded.value.lesson, at.question)
  if (!at || !found) return <Wait top={top} text={loaded.error?.message ?? 'Opening the question'} />
  return (
    <QuestionView
      key={at.question}
      top={top}
      q={found.question}
      options={at.options}
      draft={pl.draft}
      answer={pl.answer}
      replies={loaded.value!.replies}
      intro={n === 1 ? 'You placed above Pawn. Two quick questions from each lesson you’d skip. A miss puts that lesson first.' : undefined}
      next={{ label: n === all ? 'See my result' : 'Next question', press: () => change((x) => void (x.p.placement!.answer = undefined)) }}
      onDraft={(d) => change((x) => (x.p.placement!.draft = d))}
      onAnswer={(a) => change((x) => answerCheck(x.p.placement!, loaded.value!.lesson, a))}
    />
  )
}

function Result({ pl }: { pl: Placement }) {
  const s = useApp()
  const r = pl.result!
  const { p } = s
  const first = r.first ? nextLesson(s) : null
  const capped = rankIndex(r.raw) > rankIndex(r.rank)
  const kept = rankIndex(r.raw) < rankIndex(r.rank)
  const right = pl.answers.filter((a) => a.right).length
  const written = p.rank === 'pawn'
  const done = () => {
    change((x) => {
      x.p.placement = null
    })
    go({ to: 'home' })
  }
  return (
    <Page title={`You’re a ${rankInfo(r.rank).name}`} className="result" action={{ label: first ? `See lesson 1 on your path` : 'Go to Home', press: done }}>
      <div className="result-head">
        <Badge rank={r.rank} size={104} />
        <div>
          <p className="hero-number">{Math.round(r.rating)}</p>
          <p className="card-text">
            Likely between {Math.round(r.low / 10) * 10} and {Math.round(r.high / 10) * 10}. You solved {right} of {pl.answers.length}.
          </p>
        </div>
      </div>
      {capped && (
        <p className="card-text">
          Your puzzles point to {rankInfo(r.raw).name}. {capReason(pl.chesscom, r.rank)}
        </p>
      )}
      {kept && <p className="card-text">This test came out lower than your rank. Ranks never go down, so you stay a {rankInfo(r.rank).name}.</p>}
      <section>
        <h2>
          Skills <small>early estimate</small>
        </h2>
        <SkillBars values={r.skills} />
      </section>
      {first && (
        <section className="result-first">
          <h2>First up: {lessonEntry(first.id).title}</h2>
          <p className="card-text">{first.why}</p>
        </section>
      )}
      {!written && (
        <p className="card-text">
          The {rankInfo(p.rank).name} lessons aren’t written yet. Export your progress and run <code>/next-lessons</code> in Claude Code to get them. Until then you have the
          Pawn lessons and puzzles.
        </p>
      )}
    </Page>
  )
}

function capReason(chesscom: number | null, rank: RankId) {
  if (chesscom !== null && rankIndex(rank) === rankIndex(rankForChesscom(chesscom)) + PLACEMENT.maxRanksAboveChesscom)
    return `With ${chesscom} on chess.com, ${rankInfo(rank).name} is as high as the test may place you.`
  return `The test never places anyone above ${rankInfo(PLACEMENT.highestRank).name}.`
}
