/** The promotion exam: five questions from the rank's lessons, then ten puzzles. */
import { EXAM, type RankId, type SkillId } from '../config'
import { lessonsOf } from '../content/catalog'
import type { Lesson } from '../content/types'
import { finishStage } from './finish'
import { nextRank, raiseRank, rankInfo } from './path'
import { lessonOf, type Answer, type ExamState, type State } from './progress'
import { findQuestion, isRight, markAsked, optionOrder } from './questions'
import { shuffle, type Rng } from './random'
import { practiceSkills, results, startSet } from './sets'

export function startExam(s: State, rank: RankId, lessons: Lesson[], now: Date, rng: Rng = Math.random) {
  const picked = shuffle(lessons, rng).slice(0, EXAM.questions)
  const questions = picked.map((lesson) => {
    const l = lessonOf(s.p, lesson.id)
    const all = shuffle(
      lesson.concepts.flatMap((c) => c.questions),
      rng,
    )
    const q = all.find((x) => !l.asked[x.id]) ?? all.sort((a, b) => l.asked[a.id].n - l.asked[b.id].n)[0]
    const options = optionOrder(q, l.asked[q.id]?.options, rng)
    markAsked(l, q, options)
    return { lesson: lesson.id, question: q.id, options }
  })
  delete s.p.sets[`exam:${rank}`]
  s.p.exams[rank] = { startedAt: now.toISOString(), phase: 'questions', questions }
}

export const examQuestion = (e: ExamState) =>
  e.answer ? [...e.questions].reverse().find((q) => q.right !== undefined) : e.questions.find((q) => q.right === undefined)

export function answerExam(e: ExamState, lesson: Lesson, answer: Answer) {
  const at = e.questions.find((q) => q.right === undefined)
  if (!at || e.answer) return
  const found = findQuestion(lesson, at.question)
  at.right = !!found && isRight(found.question, answer)
  e.answer = answer
  e.draft = undefined
}

export function continueExam(s: State, rank: RankId, now: Date) {
  const e = s.p.exams[rank]!
  e.answer = undefined
  if (e.questions.every((q) => q.right !== undefined)) {
    e.phase = 'puzzles'
    startSet(s, `exam:${rank}`, now)
  }
}

export function examScore(s: State, rank: RankId) {
  const e = s.p.exams[rank]!
  const set = s.p.sets[`exam:${rank}`]
  return {
    questions: e.questions.filter((q) => q.right).length,
    puzzles: set ? results(set).filter(Boolean).length : 0,
  }
}

/** Marks the exam. A pass promotes me; a fail says which two skills to practice first. */
export function finishExam(s: State, rank: RankId, now: Date) {
  const e = s.p.exams[rank]!
  const score = examScore(s, rank)
  e.phase = 'result'
  e.passed = score.questions >= EXAM.questionsNeeded && score.puzzles >= EXAM.puzzlesNeeded
  finishStage(
    s,
    {
      id: `exam:${rank}`,
      kind: 'exam',
      title: `${rankInfo(rank).name} promotion exam`,
      right: score.questions + score.puzzles,
      total: EXAM.questions + EXAM.puzzles,
    },
    now,
  )
  if (e.passed) {
    const next = nextRank(rank)!.id
    raiseRank(s.p, next)
    s.p.promotion = next
    return
  }
  e.owed = Object.fromEntries(practiceSkills(s).slice(0, EXAM.retrySkills).map((k) => [k, EXAM.retryPuzzles]))
}

/** The skill I still owe puzzles in before the next try. */
export function owedSkill(s: State, rank: RankId): SkillId | null {
  const owed = s.p.exams[rank]?.owed
  if (!owed) return null
  return (Object.keys(owed) as SkillId[]).find((k) => (owed[k] ?? 0) > 0) ?? null
}

export function paidSkill(s: State, rank: RankId, skill: SkillId) {
  const e = s.p.exams[rank]
  if (!e?.owed) return
  e.owed[skill] = 0
  // Both sets done: the exam opens again, from the start.
  if (Object.values(e.owed).every((n) => n === 0)) delete s.p.exams[rank]
}

export const examLessons = (rank: RankId) =>
  lessonsOf(rank)
    .filter((l) => l.written)
    .map((l) => l.id)
