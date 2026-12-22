/**
 * The questions between the reading and the guided lesson.
 *
 * One question per concept. A miss brings a different question on the same concept. Three misses
 * among the first five send me back to the whole reading. Three misses on one concept bring a
 * second explanation. I pass when all five concepts have been answered correctly.
 */
import { GATE } from '../config'
import type { Concept, Lesson, Question } from '../content/types'
import { matingMoves } from './chess'
import type { Answer, GateState, LessonProgress } from './progress'
import { shuffle, type Rng } from './random'

export const findQuestion = (lesson: Lesson, id: string) => {
  for (const concept of lesson.concepts) {
    const question = concept.questions.find((q) => q.id === id)
    if (question) return { concept, question }
  }
  return null
}

export function isRight(q: Question, a: Answer): boolean {
  switch (q.kind) {
    case 'choice':
      return 'option' in a && a.option === 0
    case 'tap':
      return 'squares' in a && a.squares.length === q.answer.length && q.answer.every((s) => a.squares.includes(s))
    case 'play':
      return 'move' in a && (q.mate ? matingMoves(q.fen) : q.accept).includes(a.move)
  }
}

/** A new question if one is left, otherwise the one I saw longest ago. */
export function pickQuestion(l: LessonProgress, questions: Question[], rng: Rng): Question {
  const fresh = questions.filter((q) => !l.asked[q.id])
  if (fresh.length) return fresh[Math.floor(rng() * fresh.length)]
  return questions.slice().sort((a, b) => l.asked[a.id].n - l.asked[b.id].n)[0]
}

/** Shuffles the options, never into the order I saw last time. */
export function optionOrder(q: Question, before: number[] | undefined, rng: Rng): number[] | undefined {
  if (q.kind !== 'choice') return undefined
  const order = q.options.map((_, i) => i)
  for (let tries = 0; tries < 20; tries++) {
    const next = shuffle(order, rng)
    if (!before || next.some((v, i) => v !== before[i])) return next
  }
  return [...(before ?? order)].reverse()
}

/** Notes that a question has been shown, and in which order. */
export function markAsked(l: LessonProgress, q: Question, options?: number[]) {
  const n = Math.max(0, ...Object.values(l.asked).map((a) => a.n)) + 1
  l.asked[q.id] = options ? { n, options } : { n }
}

const conceptAt = (lesson: Lesson, g: GateState): Concept => lesson.concepts.find((c) => c.id === g.order[g.at])!

function ask(l: LessonProgress, lesson: Lesson, rng: Rng) {
  const g = l.gate!
  const concept = conceptAt(lesson, g)
  const q = pickQuestion(l, concept.questions, rng)
  const options = optionOrder(q, l.asked[q.id]?.options, rng)
  markAsked(l, q, options)
  g.question = q.id
  g.options = options
  g.draft = undefined
  g.answer = undefined
  // A second explanation comes before the next question on that concept.
  g.phase = l.secondDue.includes(concept.id) ? 'second' : 'ask'
}

/** Starts a new set of questions: the first time, or after going back to the reading. */
export function startQuestions(l: LessonProgress, lesson: Lesson, rng: Rng = Math.random) {
  l.gate = {
    round: (l.gate?.round ?? 0) + 1,
    order: shuffle(
      lesson.concepts.map((c) => c.id),
      rng,
    ),
    at: 0,
    question: '',
    phase: 'ask',
    passed: [],
    tried: [],
    firstMisses: 0,
  }
  l.sentBack = undefined
  ask(l, lesson, rng)
}

export function answerQuestion(l: LessonProgress, lesson: Lesson, answer: Answer, now: Date) {
  const g = l.gate
  if (!g || g.phase !== 'ask') return
  const concept = conceptAt(lesson, g)
  const found = findQuestion(lesson, g.question)
  if (!found) return
  const right = isRight(found.question, answer)
  const firstTry = !g.tried.includes(concept.id)
  if (firstTry) g.tried.push(concept.id)
  g.answer = answer
  g.draft = undefined
  if (right) {
    g.phase = 'right'
    l.misses[concept.id] = 0
    if (!g.passed.includes(concept.id)) g.passed.push(concept.id)
    // Saved with the answer itself, so closing the app here doesn't lose the pass.
    if (g.passed.length === lesson.concepts.length) l.passedAt ??= now.toISOString()
    return
  }
  g.phase = 'missed'
  if (firstTry) g.firstMisses++
  l.misses[concept.id] = (l.misses[concept.id] ?? 0) + 1
  if (l.misses[concept.id] % GATE.missesForSecondWay === 0 && !l.secondDue.includes(concept.id))
    l.secondDue.push(concept.id)
}

export const goesBackToReading = (g: GateState) => g.firstMisses >= GATE.missesBackToReading

/** Moves on after feedback. Says where that leads. */
export function continueQuestions(
  l: LessonProgress,
  lesson: Lesson,
  rng: Rng = Math.random,
): 'question' | 'reading' | 'passed' {
  const g = l.gate
  if (!g) return 'question'
  if (l.passedAt) return 'passed'
  if (g.phase === 'second') {
    l.secondDue = l.secondDue.filter((c) => c !== g.order[g.at])
    g.phase = 'ask'
    return 'question'
  }
  if (g.phase === 'missed') {
    if (goesBackToReading(g)) {
      sendBack(l)
      return 'reading'
    }
    ask(l, lesson, rng)
    return 'question'
  }
  if (g.phase === 'right') {
    g.at++
    ask(l, lesson, rng)
  }
  return 'question'
}

/** The whole reading again, then new questions. */
function sendBack(l: LessonProgress) {
  l.readingSeen = []
  l.readingDoneAt = undefined
  l.sentBack = true
  l.gate = { ...l.gate!, order: [], at: 0, question: '', phase: 'ask', passed: [], tried: [], firstMisses: 0 }
}

/**
 * Opening the reading closes the questions: the set I was on is dropped, and I get a new one.
 * After a pass the reading is free to reread.
 */
export function openReading(l: LessonProgress) {
  if (l.passedAt || !l.gate) return
  l.gate = { ...l.gate, order: [], at: 0, question: '', phase: 'ask', passed: [], tried: [], firstMisses: 0 }
}

/** True when a new set has to be drawn before anything can be asked. */
export const needsNewSet = (l: LessonProgress, lesson: Lesson) =>
  !l.passedAt && (!l.gate || l.gate.order.length === 0 || !findQuestion(lesson, l.gate.question))

/** Marks part of the reading as seen. The questions open once every part has been on screen. */
export function seeBlock(l: LessonProgress, lesson: Lesson, id: string, now: Date) {
  if (!l.readingSeen.includes(id)) l.readingSeen.push(id)
  if (lesson.reading.every((b) => l.readingSeen.includes(b.id))) l.readingDoneAt ??= now.toISOString()
}
