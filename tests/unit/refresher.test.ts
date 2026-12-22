/** When a skill slips, a refresher comes before the next lesson. */
import { describe, expect, test } from 'vitest'
import { REFRESHER } from '../../src/config'
import { currentColumn, refresherDue } from '../../src/lib/path'
import { lessonOf, type Attempt, type State } from '../../src/lib/progress'
import { answerRefresher, continueRefresher, startRefresher } from '../../src/lib/refresher'
import { planToday } from '../../src/lib/today'
import { at, fakeLesson, placed, rng } from './helpers'

/** Twenty first tries at safety puzzles, this many of them right. */
function slipping(right: number): State {
  const s = placed()
  const l = lessonOf(s.p, 'p2')
  l.readingDoneAt = l.passedAt = l.guidedDoneAt = l.doneAt = at('2026-12-19').toISOString()
  lessonOf(s.p, 'p1').doneAt = lessonOf(s.p, 'p1').passedAt = at('2026-12-18').toISOString()
  s.attempts = Array.from(
    { length: REFRESHER.window },
    (_, i): Attempt => ({ ref: `x${i}`, kind: 'puzzle', at: at('2026-12-20', `10:${10 + i}`).toISOString(), day: '2026-12-20', right: i < right, where: 'practice:p2', theme: 'hangingPiece', skill: 'safety', rating: 700 }),
  )
  return s
}

describe('the refresher', () => {
  test('it comes when the last 20 first tries drop below 60%, and not before', () => {
    expect(refresherDue(slipping(12))).toBeNull()
    const due = refresherDue(slipping(11))
    expect(due).toMatchObject({ skill: 'safety', lesson: 'p2', right: 11, of: 20 })
    const few = slipping(5)
    few.attempts.pop()
    expect(refresherDue(few)).toBeNull()
  })

  test('it’s in today’s plan, ahead of the next lesson', () => {
    const plan = planToday(slipping(8), at('2026-12-21')).plan.map((p) => p.kind)
    expect(plan).toContain('refresher')
    if (plan.includes('stage')) expect(plan.indexOf('refresher')).toBeLessThan(plan.indexOf('stage'))
  })

  test('a short reading, two new questions, then ten puzzles', () => {
    const s = slipping(8)
    const lesson = fakeLesson('p2')
    const l = lessonOf(s.p, 'p2')
    // Every question but three has been shown before.
    const all = lesson.concepts.flatMap((c) => c.questions.map((q) => q.id))
    all.slice(0, 12).forEach((id, i) => (l.asked[id] = { n: i + 1 }))
    startRefresher(s, lesson, rng())
    const r = s.p.refresher!
    expect(r).toMatchObject({ lesson: 'p2', skill: 'safety', phase: 'reading' })
    expect(r.questions).toHaveLength(REFRESHER.questions)
    for (const q of r.questions) expect(all.slice(12)).toContain(q.question)
    r.phase = 'questions'
    for (let i = 0; i < 2; i++) {
      answerRefresher(s, lesson, { option: 0 })
      continueRefresher(s, at('2026-12-21'))
    }
    expect(s.p.refresher!.phase).toBe('puzzles')
    expect(Object.keys(s.p.sets)).toContain('refresher:safety')
  })

  test('nothing else about my progress changes', () => {
    const s = slipping(8)
    const before = { rank: s.p.rank, column: currentColumn(s.p), done: s.p.lessons.p2.doneAt }
    startRefresher(s, fakeLesson('p2'), rng())
    expect({ rank: s.p.rank, column: currentColumn(s.p), done: s.p.lessons.p2.doneAt }).toEqual(before)
  })
})
