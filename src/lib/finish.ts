/** What happens whenever a stage is finished: the session list, the streak and the Today card. */
import { PRACTICE } from '../config'
import { DRILL_NAMES, THEME_NAMES } from '../content/catalog'
import { dayOf, sayDay } from './dates'
import type { Session, State } from './progress'
import { countDay } from './streak'

type Done = Omit<Session, 'at' | 'day'> & { id: string }

export function finishStage(s: State, done: Done, now: Date) {
  const { id, ...session } = done
  s.p.sessions.push({ ...session, at: now.toISOString(), day: dayOf(now) })
  tick(s, id, now)
}

/** Counts a finished stage that has no score, such as a reading. Games tick Today but not the streak. */
export function tick(s: State, id: string, now: Date, { streak } = { streak: true }) {
  const day = dayOf(now)
  if (streak) s.p.streak = countDay(s.p.streak, day)
  const { today } = s.p
  if (today?.day === day && today.plan.some((t) => t.id === id) && !today.done.includes(id)) today.done.push(id)
}

const manyOf = (theme: string) =>
  (theme.startsWith('drill-') ? DRILL_NAMES[theme.slice(6)]?.many : THEME_NAMES[theme]?.many) ?? 'puzzles'

/**
 * "You solved 8 of 10 forks today. Last week it was 5." Only when it's true: the same kind of
 * set, ten long, from an earlier day, with fewer right.
 */
export function improvement(sessions: Session[], today: string): string | null {
  const last = sessions[sessions.length - 1]
  if (!last?.theme || last.day !== today || last.total !== PRACTICE.setSize) return null
  const before = sessions
    .slice(0, -1)
    .filter((x) => x.theme === last.theme && x.total === last.total && x.day < today)
    .pop()
  if (!before || last.right <= before.right) return null
  const when = sayDay(before.day, today)
  const start = when[0].toUpperCase() + when.slice(1)
  return `You solved ${last.right} of ${last.total} ${manyOf(last.theme)} today. ${/^\d/.test(when) ? `On ${when}` : start} it was ${before.right}.`
}
