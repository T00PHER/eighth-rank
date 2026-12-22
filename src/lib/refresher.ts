/** The refresher's steps. It's added before the next lesson when a skill slips. */
import { REFRESHER } from '../config'
import type { Lesson } from '../content/types'
import { refresherDue } from './path'
import { lessonOf, type Answer, type State } from './progress'
import { findQuestion, isRight, markAsked, optionOrder } from './questions'
import { shuffle, type Rng } from './random'
import { startSet } from './sets'

export function startRefresher(s: State, lesson: Lesson, rng: Rng = Math.random) {
  const due = refresherDue(s)
  if (!due || s.p.refresher || due.lesson !== lesson.id) return
  const l = lessonOf(s.p, lesson.id)
  const all = shuffle(
    lesson.concepts.flatMap((c) => c.questions),
    rng,
  )
  // Questions I haven't seen, or the ones I saw longest ago once they run out.
  const picked = all.sort((a, b) => (l.asked[a.id]?.n ?? 0) - (l.asked[b.id]?.n ?? 0)).slice(0, REFRESHER.questions)
  s.p.refresher = {
    lesson: lesson.id,
    skill: due.skill,
    phase: 'reading',
    questions: picked.map((q) => {
      const options = optionOrder(q, l.asked[q.id]?.options, rng)
      markAsked(l, q, options)
      return { question: q.id, options }
    }),
  }
}

export function answerRefresher(s: State, lesson: Lesson, answer: Answer) {
  const r = s.p.refresher
  const at = r?.questions.find((q) => q.right === undefined)
  if (!r || !at || r.answer) return
  const found = findQuestion(lesson, at.question)
  at.right = !!found && isRight(found.question, answer)
  r.answer = answer
  r.draft = undefined
}

export function continueRefresher(s: State, now: Date) {
  const r = s.p.refresher!
  r.answer = undefined
  if (r.questions.every((q) => q.right !== undefined)) {
    r.phase = 'puzzles'
    startSet(s, `refresher:${r.skill}`, now)
  }
}
