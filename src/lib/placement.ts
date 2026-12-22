/** The placement test: 24 puzzles, each picked at the current estimate. */
import { PLACEMENT, RATING, SKILLS, type RankId, type SkillId } from '../config'
import { writtenLessons } from '../content/catalog'
import type { Lesson } from '../content/types'
import { dayOf } from './dates'
import { finishStage } from './finish'
import { isBehindMe, nextLesson, raiseRank, rankForChesscom, rankForRating, rankIndex } from './path'
import { lessonOf, type Answer, type Placement, type Progress, type PuzzleItem, type State } from './progress'
import { findQuestion, isRight, markAsked, optionOrder } from './questions'
import { shuffle, type Rng } from './random'
import { estimate, logRating } from './rating'

export const PLACEMENT_COUNT = SKILLS.reduce((n, s) => n + s.inPlacement, 0)

/** Deals the skills in rounds, so each one is met at every point of the test. */
export function makePlan(rng: Rng = Math.random): SkillId[] {
  const left = Object.fromEntries(SKILLS.map((s) => [s.id, s.inPlacement])) as Record<SkillId, number>
  const plan: SkillId[] = []
  while (plan.length < PLACEMENT_COUNT) {
    let round = shuffle(
      SKILLS.map((s) => s.id).filter((id) => left[id] > 0),
      rng,
    )
    // No skill twice in a row where one round meets the next.
    if (round.length > 1 && round[0] === plan[plan.length - 1]) round = [...round.slice(1), round[0]]
    for (const id of round) {
      plan.push(id)
      left[id]--
    }
  }
  return plan
}

export function startPlacement(p: Progress, now: Date, rng: Rng = Math.random) {
  p.placement = {
    startedAt: now.toISOString(),
    chesscom: p.chesscom,
    phase: 'rating',
    plan: makePlan(rng),
    answers: [],
  }
}

export const estimateNow = (pl: Placement) => estimate(pl.answers)

/** The two caps: at most one rank above what chess.com suggests, and never above Rook. */
export function capRank(raw: RankId, chesscom: number | null): RankId {
  const order: RankId[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
  let top = rankIndex(PLACEMENT.highestRank)
  if (chesscom !== null) top = Math.min(top, rankIndex(rankForChesscom(chesscom)) + PLACEMENT.maxRanksAboveChesscom)
  return order[Math.min(rankIndex(raw), top)]
}

/** The final number: the estimate minus half its standard deviation. */
export const finalRating = (mean: number, sd: number) => mean - PLACEMENT.shaveSd * sd

/** Saves my one try at a puzzle. */
export function answerPuzzle(s: State, item: PuzzleItem, right: boolean, now: Date) {
  s.p.placement!.answers.push({ id: item.id, rating: item.rating, skill: item.skill, right })
  s.attempts.push({
    at: now.toISOString(),
    day: dayOf(now),
    kind: 'puzzle',
    ref: item.id,
    right,
    where: 'placement',
    skill: item.skill,
    rating: item.rating,
  })
}

export const testDone = (pl: Placement) => pl.answers.length >= pl.plan.length

/** Works out the rating and the rank once all the puzzles are answered. */
export function scoreTest(pl: Placement) {
  const est = estimateNow(pl)
  const rating = finalRating(est.mean, est.sd)
  const raw = rankForRating(rating)
  const skills = Object.fromEntries(
    SKILLS.map((k) => [
      k.id,
      estimate(
        pl.answers.filter((a) => a.skill === k.id),
        rating,
        PLACEMENT.skillSd,
      ).mean,
    ]),
  ) as Record<SkillId, number>
  return { est, rating, raw, rank: capRank(raw, pl.chesscom), skills }
}

/** Written lessons below my new rank that I haven't finished. */
export const skippedLessons = (p: Progress, rank: RankId) =>
  writtenLessons()
    .filter((l) => rankIndex(l.rank) < rankIndex(rank) && !isBehindMe(p, l.id))
    .map((l) => l.id)

/** Two questions, on two different concepts, from each lesson I'd be skipping. */
export function drawCheck(s: State, lessons: Lesson[], rng: Rng = Math.random) {
  const pl = s.p.placement!
  pl.check = lessons.flatMap((lesson) => {
    const l = lessonOf(s.p, lesson.id)
    return shuffle(lesson.concepts, rng)
      .slice(0, PLACEMENT.questionsPerSkippedLesson)
      .map((concept) => {
        const fresh = concept.questions.filter((q) => !l.asked[q.id])
        const q = shuffle(fresh.length ? fresh : concept.questions, rng)[0]
        const options = optionOrder(q, l.asked[q.id]?.options, rng)
        markAsked(l, q, options)
        return { lesson: lesson.id, question: q.id, options }
      })
  })
  pl.phase = 'check'
}

/** The check question on the screen: the one I've just answered, or the next one. */
export const checkQuestion = (pl: Placement) =>
  pl.answer ? [...pl.check!].reverse().find((c) => c.right !== undefined) : pl.check!.find((c) => c.right === undefined)

export function answerCheck(pl: Placement, lesson: Lesson, answer: Answer) {
  const at = pl.check!.find((c) => c.right === undefined)
  if (!at || pl.answer) return
  const found = findQuestion(lesson, at.question)
  at.right = !!found && isRight(found.question, answer)
  pl.answer = answer
  pl.draft = undefined
}

/** Settles rank, ratings and path. Ranks only go up; ratings can go either way. */
export function settle(s: State, now: Date) {
  const { p } = s
  const pl = p.placement!
  const { est, rating, raw, rank, skills } = scoreTest(pl)
  const at = now.toISOString()
  p.chesscom = pl.chesscom
  raiseRank(p, rank)
  p.placedAt = at
  p.ratings = {
    overall: { r: rating, sd: Math.max(RATING.floor, est.sd), n: pl.answers.length },
    skills: Object.fromEntries(
      SKILLS.map((k) => [k.id, { r: skills[k.id], sd: PLACEMENT.skillSd * 0.75, n: k.inPlacement }]),
    ) as Progress['ratings']['skills'],
    early: true,
  }
  logRating(p, now)
  const lessons = [...new Set((pl.check ?? []).map((c) => c.lesson))]
  for (const id of lessons) {
    const both = pl.check!.filter((c) => c.lesson === id).every((c) => c.right)
    if (both) lessonOf(p, id).testedOutAt = at
    else if (!p.firstUp.includes(id)) p.firstUp.push(id)
  }
  pl.phase = 'result'
  pl.result = { rating, low: est.low, high: est.high, raw, rank: p.rank, skills, first: null }
  pl.result.first = nextLesson(s)?.id ?? null
  finishStage(
    s,
    {
      id: 'placement',
      kind: 'placement',
      title: 'Placement test',
      right: pl.answers.filter((a) => a.right).length,
      total: pl.answers.length,
    },
    now,
  )
}
