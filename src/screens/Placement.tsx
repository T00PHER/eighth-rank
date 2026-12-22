/** The placement test: a rating to start from, 24 puzzles with no verdicts, a few check questions, and the result. */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { DEPTH, PLACEMENT, type RankId } from '../config'
import { lessonEntry } from '../content/catalog'
import { loadLesson } from '../content/load'
import { Board } from '../components/Board'
import { useAsync } from '../components/hooks'
import { Coach, Play, TopBar } from '../components/Play'
import { Badge } from '../components/Piece'
import { usePlayback, type Frame } from '../components/playback'
import { QuestionView } from '../components/QuestionView'
import { Wait } from '../components/Wait'
import { Chess, COLOR_NAMES, playUci } from '../lib/chess'
import { think } from '../lib/engine'
import { nextLesson, rankForChesscom, rankIndex, rankInfo } from '../lib/path'
import {
  answerCheck,
  answerPuzzle,
  drawCheck,
  estimateNow,
  PLACEMENT_COUNT,
  scoreTest,
  settle,
  skippedLessons,
  startPlacement,
  testDone,
} from '../lib/placement'
import type { Placement } from '../lib/progress'
import { puzzles } from '../lib/puzzles'
import { findQuestion } from '../lib/questions'
import { answerAt, judgeMove, movesToFind, puzzleSide } from '../lib/solve'
import { sound } from '../lib/sound'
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
            <li>You won’t hear right or wrong until the end. Sometimes you’ll play two or three moves in a row.</li>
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
  const over = testDone(pl)
  const waiting = !over && !pl.current

  const serve = useCallback(async () => {
    setError(null)
    try {
      const s = getState()
      const live = s.p.placement!
      const skill = live.plan[live.answers.length]
      const item = await puzzles.forPlacement(skill, estimateNow(live).mean, triedIds(s), Math.random)
      change((x) => {
        const mine = x.p.placement
        if (mine && !mine.current && mine.answers.length === live.answers.length) mine.current = { item, played: [], missed: false }
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])
  useEffect(() => {
    if (waiting) void serve()
  }, [waiting, pl.answers.length, serve])

  // All 24 done: straight to the result, or to the questions from lessons I'd be skipping.
  useEffect(() => {
    if (!over) return
    const s = getState()
    const { rank } = scoreTest(s.p.placement!)
    const skipped = skippedLessons(s.p, rankIndex(rank) > rankIndex(s.p.rank) ? rank : s.p.rank)
    if (!skipped.length) {
      change((x, now) => settle(x, now))
      return
    }
    Promise.all(skipped.map(loadLesson)).then(
      (all) => change((x) => drawCheck(x, all.map((l) => l.lesson))),
      (e: Error) => setError(e.message),
    )
  }, [over])

  const n = Math.min(pl.answers.length + 1, PLACEMENT_COUNT)
  const top = (
    <TopBar title={title} count={`${n}/${PLACEMENT_COUNT}`} onClose={home}>
      <span className="bar thin" role="progressbar" aria-label="Puzzles done" aria-valuemin={0} aria-valuemax={PLACEMENT_COUNT} aria-valuenow={pl.answers.length}>
        <i style={{ width: `${(100 * pl.answers.length) / PLACEMENT_COUNT}%` }} />
      </span>
    </TopBar>
  )
  if (error) return <Wait top={top} text={`${error}. Check that you’re online for the first load, then try again.`} action={{ label: 'Try again', press: serve }} />
  if (!pl.current) return <Wait top={top} text={over ? 'Working out your result' : 'Picking the next puzzle'} />
  return <TestPuzzle key={pl.current.item.id} current={pl.current} top={top} />
}

/**
 * One puzzle of the test. The board never says whether a move was right: after a wrong one the
 * opponent answers as usual, and I play as many moves as the solution has. If an answer ends the
 * game first, usually by checkmating me, the puzzle ends there.
 */
function TestPuzzle({ current, top }: { current: NonNullable<Placement['current']>; top: ReactNode }) {
  const { item, played, missed } = current
  const side = puzzleSide(item)
  const need = movesToFind(item)

  // The game so far: my moves, and each reply, from the solution while I'm on it.
  const line = [item.moves[0], ...played]
  const fens: Frame[] = [{ fen: item.fen }]
  for (const uci of line) {
    const next = playUci(fens[fens.length - 1].fen, uci)
    if (next) fens.push({ fen: next.fen, last: uci })
  }
  const now = fens[fens.length - 1]
  const mine = now.fen.split(' ')[1] === side
  const moved = Math.ceil(played.length / 2)
  const end = mine ? endOf(now.fen) : null

  const finish = useCallback((right: boolean) => change((x, t) => answerPuzzle(x, item, right, t)), [item])

  useAsync(!mine && moved < need ? `${item.id}/${played.length}` : null, async () => {
    // On the solution, the reply comes from the puzzle. Off it, the engine answers.
    const reply = missed ? (await think(now.fen, DEPTH.app)).move : item.moves[1 + played.length]
    change((x) => {
      const live = x.p.placement?.current
      if (live && live.item.id === item.id && live.played.length === played.length) live.played.push(reply)
    })
    return true
  })

  const play = (uci: string) => {
    sound(playUci(now.fen, uci)?.move.captured ? 'capture' : 'move')
    const step = played.length
    const right = !missed && judgeMove(item, step, uci) === 'right'
    const early = right && uci !== answerAt(item, step)
    const after = playUci(now.fen, uci)!.fen
    const last = moved + 1 >= need || early || new Chess(after).isGameOver()
    if (last) return finish(right)
    change((x) => {
      const live = x.p.placement!.current!
      live.played.push(uci)
      live.missed ||= !right
    })
  }
  const shown = usePlayback(fens.slice(-2), `${item.id}/${played.length}`, played.length ? 380 : 700)
  if (end && shown.over)
    return (
      <Play top={top} board={<Board fen={now.fen} side={side} last={now.last} />} action={{ label: 'Next puzzle', press: () => finish(false) }}>
        <Coach head={end}>The game is over, so this puzzle ends here.</Coach>
      </Play>
    )
  return (
    <Play
      top={top}
      board={<Board fen={shown.fen} side={side} last={shown.last} onMove={mine && !end && shown.over ? play : undefined} />}
      action={{ label: 'I don’t know', press: () => finish(false) }}
      quiet
    >
      <Coach head={`You’re ${COLOR_NAMES[side]}`}>{moved === 0 ? 'Find the best move.' : 'Keep going: find the next move.'}</Coach>
    </Play>
  )
}

/** How the game ended, if it has. */
function endOf(fen: string) {
  const game = new Chess(fen)
  if (!game.isGameOver()) return null
  return game.isCheckmate() ? 'Checkmate' : game.isStalemate() ? 'Stalemate' : 'Draw'
}

function Check({ pl }: { pl: Placement }) {
  const at = pl.check!.find((c) => c.right === undefined)
  const n = pl.check!.indexOf(at!) + 1
  const loaded = useAsync(at?.lesson ?? null, () => loadLesson(at!.lesson))
  useEffect(() => {
    if (!at) change((x, now) => settle(x, now))
  }, [!at])
  const top = <TopBar title="Lessons you’d skip" count={`${n || pl.check!.length}/${pl.check!.length}`} onClose={home} />
  const found = at && loaded.value && findQuestion(loaded.value.lesson, at.question)
  if (!at || !found) return <Wait top={top} text={loaded.error?.message ?? 'Opening the question'} />
  return (
    <QuestionView
      key={at.question}
      top={top}
      q={found.question}
      options={at.options}
      draft={pl.draft}
      replies={loaded.value!.replies}
      intro={n === 1 ? 'You placed above Pawn. Two quick questions from each lesson you’d skip. A miss puts that lesson first.' : undefined}
      next={{ label: 'Next' }}
      onDraft={(d) => change((x) => (x.p.placement!.draft = d))}
      onAnswer={(a) => change((x) => answerCheck(x.p.placement!, loaded.value!.lesson, a))}
      silent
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
