import { describe, expect, it } from 'vitest'
import { freshLesson } from '../../src/lib/progress'
import {
  answerQuestion,
  continueQuestions,
  needsNewSet,
  openReading,
  optionOrder,
  seeBlock,
  startQuestions,
} from '../../src/lib/questions'
import { at, fakeLesson, rng } from './helpers'

const lesson = fakeLesson()
const now = at('2026-12-21')
const RIGHT = { option: 0 }
const WRONG = { option: 1 }

function begin() {
  const l = freshLesson()
  l.readingDoneAt = now.toISOString()
  const r = rng()
  startQuestions(l, lesson, r)
  return { l, r, conceptOf: () => l.gate!.question.split('-q')[0] }
}

describe('the questions', () => {
  it('opens only after every part of the reading has been on screen', () => {
    const l = freshLesson()
    seeBlock(l, lesson, 'r1', now)
    seeBlock(l, lesson, 'r3', now)
    expect(l.readingDoneAt).toBeUndefined()
    seeBlock(l, lesson, 'r2', now)
    expect(l.readingDoneAt).toBeDefined()
  })

  it('asks one question per concept and passes on five right answers, not four', () => {
    const { l, r, conceptOf } = begin()
    const seen = new Set<string>()
    for (let i = 0; i < 5; i++) {
      expect(l.passedAt).toBeUndefined()
      seen.add(conceptOf())
      answerQuestion(l, lesson, RIGHT, now)
      expect(continueQuestions(l, lesson, r)).toBe(i < 4 ? 'question' : 'passed')
    }
    expect(seen.size).toBe(5)
    expect(l.passedAt).toBeDefined()
  })

  it('asks a different question on the same concept after a miss, and blocks until it is right', () => {
    const { l, r, conceptOf } = begin()
    const concept = conceptOf()
    const first = l.gate!.question
    answerQuestion(l, lesson, WRONG, now)
    expect(l.gate!.phase).toBe('missed')
    expect(continueQuestions(l, lesson, r)).toBe('question')
    expect(conceptOf()).toBe(concept)
    expect(l.gate!.question).not.toBe(first)
    answerQuestion(l, lesson, RIGHT, now)
    continueQuestions(l, lesson, r)
    expect(conceptOf()).not.toBe(concept)
  })

  it('sends me back to the whole reading after three misses among the first five', () => {
    const { l, r } = begin()
    for (let miss = 1; miss <= 3; miss++) {
      const asked = l.gate!.question
      answerQuestion(l, lesson, WRONG, now)
      const next = continueQuestions(l, lesson, r)
      if (miss < 3) {
        expect(next).toBe('question')
        expect(l.gate!.question).not.toBe(asked)
        answerQuestion(l, lesson, RIGHT, now)
        continueQuestions(l, lesson, r)
      } else expect(next).toBe('reading')
    }
    expect(l.readingDoneAt).toBeUndefined()
    expect(l.readingSeen).toEqual([])
    expect(l.sentBack).toBe(true)
    // The next set starts from zero, with questions I haven't seen wherever there are any.
    const before = new Set(Object.keys(l.asked))
    startQuestions(l, lesson, r)
    expect(l.gate!.passed).toEqual([])
    expect(l.gate!.round).toBe(2)
    expect(before.has(l.gate!.question)).toBe(false)
  })

  it('counts only the first try at each concept toward going back', () => {
    const { l, r } = begin()
    for (let i = 0; i < 2; i++) {
      answerQuestion(l, lesson, WRONG, now)
      expect(continueQuestions(l, lesson, r)).toBe('question')
    }
    expect(l.gate!.firstMisses).toBe(1)
  })

  it('explains a concept a second way after three misses on it, before asking again', () => {
    const { l, r, conceptOf } = begin()
    const concept = conceptOf()
    for (let i = 0; i < 3; i++) {
      expect(l.gate!.phase).toBe('ask')
      answerQuestion(l, lesson, WRONG, now)
      continueQuestions(l, lesson, r)
    }
    expect(l.gate!.phase).toBe('second')
    expect(conceptOf()).toBe(concept)
    // Answers don't count while the explanation is up.
    answerQuestion(l, lesson, RIGHT, now)
    expect(l.gate!.passed).toEqual([])
    continueQuestions(l, lesson, r)
    expect(l.gate!.phase).toBe('ask')
  })

  it('brings back the question seen longest ago, with its options shuffled', () => {
    const { l, r, conceptOf } = begin()
    const concept = conceptOf()
    const order: string[] = [l.gate!.question]
    const shown = new Map([[l.gate!.question, l.gate!.options!]])
    for (let i = 0; i < 6; i++) {
      answerQuestion(l, lesson, WRONG, now)
      continueQuestions(l, lesson, r)
      if (l.gate!.phase === 'second') continueQuestions(l, lesson, r)
      const q = l.gate!.question
      if (i >= 2) {
        expect(q).toBe(order[order.length - 3])
        expect(l.gate!.options).not.toEqual(shown.get(q))
      }
      order.push(q)
      shown.set(q, l.gate!.options!)
    }
    expect(new Set(order.slice(0, 3)).size).toBe(3)
    expect(order.every((q) => q.startsWith(concept))).toBe(true)
  })

  it('never repeats an option order straight away', () => {
    const q = lesson.concepts[0].questions[0]
    const r = rng()
    let last: number[] | undefined
    for (let i = 0; i < 200; i++) {
      const next = optionOrder(q, last, r)!
      expect(next).not.toEqual(last)
      expect([...next].sort()).toEqual([0, 1, 2, 3])
      last = next
    }
  })

  it('gives a new set when I go back to the reading, and leaves a pass alone', () => {
    const { l, r } = begin()
    answerQuestion(l, lesson, RIGHT, now)
    openReading(l)
    expect(needsNewSet(l, lesson)).toBe(true)
    startQuestions(l, lesson, r)
    expect(l.gate!.passed).toEqual([])
    l.passedAt = now.toISOString()
    const gate = structuredClone(l.gate)
    openReading(l)
    expect(l.gate).toEqual(gate)
  })
})
