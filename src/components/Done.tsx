/** The short stop after a finished stage: what I did, what changed, and what's next. */
import { useSyncExternalStore, type ReactNode } from 'react'
import type { RankId } from '../config'
import { dayOf } from '../lib/dates'
import { improvement } from '../lib/finish'
import { useApp } from '../lib/store'
import { streakNow } from '../lib/streak'
import { nextUp } from '../lib/today'
import { go } from '../router'
import { Column } from './Column'
import { useEnter } from './hooks'
import { FlameIcon } from './icons'

export type DoneInfo = {
  title: string
  text?: ReactNode
  score?: { right: number; total: number; of?: string }
  /** My piece climbs from the square below: a lesson was finished. */
  climb?: { rank: RankId; column: number; fromRow: number }
  /** Shown when this set can be compared with an earlier one. */
  compare?: boolean
}

let current: DoneInfo | null = null
const listeners = new Set<() => void>()

/** It lives outside the router: a finished review or exam closes its own door behind it. */
export function showDone(info: DoneInfo | null) {
  current = info
  listeners.forEach((l) => l())
}

export const useDone = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )

export function DoneScreen({ title, text, score, climb, compare }: DoneInfo) {
  const s = useApp()
  const today = dayOf(new Date())
  const next = nextUp(s)
  const streak = streakNow(s.p.streak, today)
  const better = compare ? improvement(s.p.sessions, today) : null
  const onward = () => {
    showDone(null)
    go(next.door)
  }
  useEnter(onward)
  return (
    <main className={climb ? 'done with-column' : 'done'}>
      <div className="done-body">
        {climb && <Column rank={climb.rank} column={climb.column} fromRow={climb.fromRow} size="tall" />}
        <div className="done-text">
          <h1>{title}</h1>
          {score && (
            <p className="done-score num">
              <strong>{score.right}</strong> of {score.total}
              <span>{score.of ?? 'right on the first try'}</span>
            </p>
          )}
          {better && <p className="done-better">{better}</p>}
          {text && <div className="done-note">{text}</div>}
          {streak.doneToday && (
            <p className="done-streak">
              <FlameIcon /> Day {streak.count} of your streak
              {streak.freezes > 0 && `, with ${streak.freezes} freeze${streak.freezes === 1 ? '' : 's'} in hand`}
            </p>
          )}
        </div>
      </div>
      <footer className="done-action">
        <p className="next-what">Next: {next.what}</p>
        <button className="btn" onClick={onward} data-main>
          {next.label}
        </button>
        <button
          className="link"
          onClick={() => {
            showDone(null)
            go({ to: 'home' })
          }}
        >
          Stop here for now
        </button>
      </footer>
    </main>
  )
}
