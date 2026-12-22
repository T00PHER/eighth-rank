import { describe, expect, it } from 'vitest'
import { allowed, currentStage, isOpen, STAGES } from '../../src/lib/gate'
import { freshLesson, freshProgress, lessonOf, type LessonProgress } from '../../src/lib/progress'
import { at, placed } from './helpers'

const T = '2026-12-21T10:00:00.000Z'
const lesson = (over: Partial<LessonProgress>): LessonProgress => ({ ...freshLesson(), ...over })
const open = (s: ReturnType<typeof placed>, id = 'p1') => STAGES.filter((stage) => isOpen(s, { to: 'lesson', id, stage }))

describe('the gate', () => {
  it('opens the four stages one at a time, in order', () => {
    const s = placed()
    expect(open(s)).toEqual(['reading'])
    s.p.lessons.p1 = lesson({ readingSeen: ['r1'] })
    expect(open(s)).toEqual(['reading'])
    s.p.lessons.p1 = lesson({ readingDoneAt: T })
    expect(open(s)).toEqual(['reading', 'questions'])
    s.p.lessons.p1 = lesson({ readingDoneAt: T, passedAt: T })
    expect(open(s)).toEqual(['reading', 'questions', 'guided'])
    s.p.lessons.p1 = lesson({ readingDoneAt: T, passedAt: T, guidedDoneAt: T })
    expect(open(s)).toEqual([...STAGES])
  })

  it('never opens a later stage because of a flag set out of order', () => {
    const s = placed()
    s.p.lessons.p1 = lesson({ readingSeen: ['r1'], guidedDoneAt: T })
    expect(open(s)).toEqual(['reading'])
    s.p.lessons.p1 = lesson({ readingDoneAt: T, guidedDoneAt: T })
    expect(open(s)).toEqual(['reading', 'questions'])
  })

  it('turns every address for a closed stage into the stage I am on', () => {
    const s = placed()
    lessonOf(s.p, 'p1').readingDoneAt = T
    for (const stage of ['guided', 'practice'] as const)
      expect(allowed(s, { to: 'lesson', id: 'p1', stage })).toEqual({ to: 'lesson', id: 'p1', stage: 'questions' })
    expect(currentStage(s, 'p1')).toBe('questions')
  })

  it('keeps later lessons, unwritten lessons and made-up lessons closed', () => {
    const s = placed()
    for (const id of ['p2', 'p7', 'n1', 'zzz']) expect(allowed(s, { to: 'lesson', id, stage: 'practice' })).toEqual({ to: 'learn' })
  })

  it('opens nothing but the first steps before the placement test', () => {
    const s = { p: freshProgress(at('2026-12-21')), attempts: [] }
    expect(allowed(s, { to: 'lesson', id: 'p1', stage: 'reading' })).toEqual({ to: 'home' })
    expect(allowed(s, { to: 'learn' })).toEqual({ to: 'home' })
    // The Home Screen step comes before the test.
    expect(allowed(s, { to: 'placement' })).toEqual({ to: 'install' })
    s.p.install = 'done'
    expect(allowed(s, { to: 'placement' })).toEqual({ to: 'placement' })
  })

  it('opens a Puzzles theme only once its questions are passed', () => {
    const s = placed()
    lessonOf(s.p, 'p1').doneAt = T
    s.p.lessons.p2 = lesson({ readingDoneAt: T })
    expect(isOpen(s, { to: 'theme', id: 'hangingPiece' })).toBe(false)
    expect(allowed(s, { to: 'theme', id: 'hangingPiece' })).toEqual({ to: 'puzzles' })
    expect(isOpen(s, { to: 'weak' })).toBe(false)
    s.p.lessons.p2.passedAt = T
    expect(isOpen(s, { to: 'theme', id: 'hangingPiece' })).toBe(true)
    expect(isOpen(s, { to: 'theme', id: 'mateIn1' })).toBe(false)
    expect(isOpen(s, { to: 'theme', id: 'nonsense' })).toBe(false)
  })
})
