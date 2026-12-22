/** Runs a set of puzzles and drills, one at a time, and saves every step. */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { PRACTICE } from '../config'
import { loadLesson } from '../content/load'
import type { Stage } from '../lib/gate'
import { type Item, type SetState } from '../lib/progress'
import { puzzles } from '../lib/puzzles'
import { itemOver, lastTen, nextNeed, recordFirstTry, results, serve, setDone, setKind, setLength, startSet } from '../lib/sets'
import { change, getState, useApp } from '../lib/store'
import { go } from '../router'
import { useAsync } from './hooks'
import { TopBar, type Action } from './Play'
import { DrillPlayer, PlayoutPlayer, PLAYOUT_SAY, PositionPlayer, PuzzlePlayer, type Runner } from './players'
import { Wait } from './Wait'

type Props = {
  id: string
  title: string
  stage?: Stage
  /** Settles a finished set. Runs once, after I press the last button. */
  onFinish: (set: SetState) => void
  finishLabel?: string
  oneTry?: boolean
  /** Theme sets say what to look for. Mixed sets don't. */
  themed?: boolean
}

export function SetPlayer({ id, title, stage, onFinish, finishLabel = 'Finish', oneTry, themed }: Props) {
  const s = useApp()
  const set = s.p.sets[id]
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const serveNext = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      if (!getState().p.sets[id]) change((x, now) => void startSet(x, id, now))
      const at = getState()
      const now = at.p.sets[id]
      // Everything due was finished in another window.
      if (setLength(now) === 0) return onFinish(now)
      const item = await puzzles.fetch(at, nextNeed(at, now))
      change((x) => {
        const live = x.p.sets[id]
        if (live && (live.items.length === 0 || itemOver(live))) serve(live, item)
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [id])

  const empty = !set || set.items.length === 0
  useEffect(() => {
    if (empty) void serveNext()
  }, [empty, id, serveNext])

  const top = (
    <TopBar title={title} stage={stage} count={set && countOf(set)} onClose={() => go({ to: 'home' })}>
      {set && setKind(id) !== 'review' && <Dots set={set} />}
    </TopBar>
  )
  if (error)
    return (
      <Wait top={top} text={`${error}. Check that you’re online for the first load, then try again.`} action={{ label: 'Try again', press: serveNext }} />
    )
  if (empty) return <Wait top={top} text="Finding the next one" />

  const { item } = set.items[set.items.length - 1]
  const next: Action = setDone(set)
    ? { label: finishLabel, press: () => onFinish(getState().p.sets[id]) }
    : { label: setKind(id) === 'review' ? 'Next one' : item.type === 'puzzle' ? 'Next puzzle' : 'Next one', press: serveNext, disabled: busy }

  const runner: Runner = {
    run: set.run,
    top,
    next,
    oneTry,
    save: (edit, first) =>
      change((x, now) => {
        const live = x.p.sets[id]
        if (!live) return
        edit(live.run)
        if (first !== undefined) recordFirstTry(x, live, first, now)
      }),
    after: set.items[set.items.length - 1].right === false && setKind(id) !== 'review' && <p className="hint">Saved for review. It comes back tomorrow.</p>,
  }
  return <ItemPlayer key={`${id}/${set.items.length}`} item={item} runner={runner} themed={themed} />
}

function ItemPlayer({ item, runner, themed }: { item: Item; runner: Runner; themed?: boolean }): ReactNode {
  switch (item.type) {
    case 'puzzle':
      return <PuzzlePlayer item={item} runner={runner} themed={themed} />
    case 'drill':
      return <DrillPlayer item={item} runner={runner} />
    case 'playout':
      return <PlayoutPlayer id={item.id} fen={item.fen} side={item.side} say={PLAYOUT_SAY[item.pieces]} runner={runner} />
    case 'position':
      return <LessonPosition lesson={item.lesson} id={item.id} runner={runner} />
  }
}

function LessonPosition({ lesson, id, runner }: { lesson: string; id: string; runner: Runner }) {
  const loaded = useAsync(lesson, () => loadLesson(lesson))
  const guided = loaded.value?.lesson.guided.find((g) => g.id === id)
  const playout = loaded.value?.lesson.playouts?.find((g) => g.id === id)
  if (guided) return <PositionPlayer guided={guided} replies={loaded.value!.replies} runner={runner} />
  if (playout) return <PlayoutPlayer id={id} fen={playout.fen} side={playout.side} say={playout.say} runner={runner} />
  return <Wait top={runner.top} text={loaded.error?.message ?? 'Setting up the board'} action={loaded.error ? runner.next : undefined} />
}

/** "7 of 10", or how many of the last ten are right in practice. */
function countOf(set: SetState) {
  const length = setLength(set)
  if (length !== null) return `${Math.max(1, set.items.length)}/${length}`
  return `${lastTen(set)}/${PRACTICE.needed}`
}

/** One dot for each of the last ten tries. */
function Dots({ set }: { set: SetState }) {
  const all = results(set)
  const length = setLength(set)
  const shown = length === null ? all.slice(-PRACTICE.window) : all
  const slots = length ?? PRACTICE.window
  const right = shown.filter(Boolean).length
  return (
    <span className="dots" role="img" aria-label={`${right} of the last ${shown.length} right on the first try`}>
      {Array.from({ length: slots }, (_, i) => (
        <i key={i} className={shown[i] === undefined ? '' : shown[i] ? 'hit' : 'miss'} />
      ))}
    </span>
  )
}
