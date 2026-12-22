/** One finished stage a day keeps the streak. Every seventh day earns a freeze, and I can hold two. */
import { STREAK } from '../config'
import { daysBetween } from './dates'
import type { Streak } from './progress'

/** Days with nothing finished, between the last good day and today. Today itself isn't missed yet. */
const missed = (s: Streak, today: string) => (s.last ? Math.max(0, daysBetween(s.last, today) - 1) : 0)

/** Counts a finished stage. Only the first one each day changes anything. */
export function countDay(s: Streak, today: string): Streak {
  if (s.last && daysBetween(s.last, today) <= 0) return s
  const gap = missed(s, today)
  const held = s.last !== null && gap <= s.freezes
  const count = held ? s.count + 1 : 1
  let freezes = held ? s.freezes - gap : s.freezes
  if (count % STREAK.freezeEvery === 0) freezes = Math.min(STREAK.maxFreezes, freezes + 1)
  return { count, best: Math.max(s.best, count), last: today, freezes }
}

/** The streak as it stands right now. */
export function streakNow(s: Streak, today: string) {
  const gap = missed(s, today)
  const alive = s.last !== null && gap <= s.freezes
  const doneToday = s.last === today
  const freezes = alive ? s.freezes - gap : s.freezes
  return {
    count: alive ? s.count : 0,
    freezes,
    doneToday,
    /** Nothing finished today, and no freeze left to cover it. */
    endsTonight: alive && !doneToday && s.count > 0 && freezes === 0,
  }
}
