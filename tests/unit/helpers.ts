import type { Concept, Lesson, Question } from '../../src/content/types'
import { freshProgress, type State } from '../../src/lib/progress'
import { seeded } from '../../src/lib/random'

export const FEN = 'rnbqkb1r/ppp1pppp/8/3n4/2B5/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 4'
export const at = (day: string, time = '12:00') => new Date(`${day}T${time}:00`)
export const rng = () => seeded(7)

/** A small stand-in lesson: five concepts with three questions each. */
export function fakeLesson(id = 'p2'): Lesson {
  const base = { fen: FEN, from: '', side: 'b' as const, why: '' }
  const concept = (c: number): Concept => ({
    id: `${id}-c${c}`,
    name: `Concept ${c}`,
    para: 'r1',
    questions: [1, 2, 3].map(
      (n): Question => ({
        ...base,
        id: `${id}-c${c}-q${n}`,
        ask: '?',
        kind: 'choice',
        options: ['right', { text: 'a', wrong: '' }, { text: 'b', wrong: '' }, { text: 'c', wrong: '' }],
      }),
    ),
    secondWay: { ...base, text: '' },
  })
  return {
    id,
    about: '',
    reading: [
      { id: 'r1', kind: 'text', text: 'One' },
      { id: 'r2', kind: 'text', text: 'Two' },
      { id: 'r3', kind: 'do', text: 'Do' },
    ],
    short: [],
    concepts: [1, 2, 3, 4, 5].map(concept),
    guided: [],
  }
}

/** Someone who has just been placed at Pawn. */
export function placed(day = '2026-12-21'): State {
  const p = freshProgress(at(day))
  p.install = 'done'
  p.placedAt = at(day).toISOString()
  return { p, attempts: [] }
}
