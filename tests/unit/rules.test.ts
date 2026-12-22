import { describe, expect, it } from 'vitest'
import { EXAM, RANKS, SKILLS } from '../../src/config'
import { writtenLessons } from '../../src/content/catalog'
import { finishExam, owedSkill, paidSkill } from '../../src/lib/exam'
import { finishStage, improvement } from '../../src/lib/finish'
import { isOpen } from '../../src/lib/gate'
import { columnSquares, enterUsChess, nextLesson, refresherDue, unlockExam } from '../../src/lib/path'
import { capRank, makePlan, settle, startPlacement } from '../../src/lib/placement'
import { lessonOf, type Attempt, type PuzzleItem, type State } from '../../src/lib/progress'
import { estimate, expected, updated } from '../../src/lib/rating'
import { recordFirstTry, serve, setDone, startSet } from '../../src/lib/sets'
import { countDay, streakNow } from '../../src/lib/streak'
import { nextUp, planToday } from '../../src/lib/today'
import { addDays } from '../../src/lib/dates'
import { at, placed, rng } from './helpers'

const DAY = '2026-12-21'
const now = at(DAY)
const T = now.toISOString()

const puzzle = (id: string, over: Partial<PuzzleItem> = {}): PuzzleItem => ({
  type: 'puzzle',
  id,
  fen: '4r3/2p4p/5pp1/pk6/3B4/1N5P/1PP2KP1/8 w - - 6 31',
  moves: ['d4f6', 'e8f8', 'f2e2', 'f8f6'],
  rating: 800,
  skill: 'safety',
  theme: 'hangingPiece',
  themes: ['hangingPiece'],
  ...over,
})

function solve(s: State, id: string, right: boolean[], when = now) {
  const set = s.p.sets[id] ?? startSet(s, id, when)
  for (const r of right) {
    serve(set, puzzle(`${id}-${set.items.length}`))
    recordFirstTry(s, set, r, when)
    set.run.phase = 'solved'
  }
  return set
}

const finishPawn = (s: State) => {
  for (const l of writtenLessons('pawn')) Object.assign(lessonOf(s.p, l.id), { readingDoneAt: T, passedAt: T, guidedDoneAt: T, doneAt: T })
}

describe('practice', () => {
  it('needs ten items and 7 of the last 10 right on the first try', () => {
    const s = placed()
    const set = solve(s, 'practice:p2', [true, true, true, true, true, true, true])
    expect(setDone(set)).toBe(false)
    solve(s, 'practice:p2', [false, false, false])
    expect(setDone(set)).toBe(true)
  })
  it('keeps serving until the last ten are good enough', () => {
    const s = placed()
    const set = solve(s, 'practice:p2', [false, false, false, false, true, true, true, true, true, true])
    expect(setDone(set)).toBe(false)
    solve(s, 'practice:p2', [true])
    expect(setDone(set)).toBe(true)
  })
  it('counts only the first try', () => {
    const s = placed()
    const set = solve(s, 'practice:p2', [false])
    recordFirstTry(s, set, true, now)
    expect(set.items[0].right).toBe(false)
    expect(s.attempts).toHaveLength(1)
  })
})

describe('ratings', () => {
  it('move on a first try at a Lichess puzzle, and not on a drill or a review', () => {
    const s = placed()
    const before = s.p.ratings.overall.r
    solve(s, 'practice:p2', [true])
    const after = s.p.ratings.overall.r
    expect(after).toBeGreaterThan(before)
    expect(s.p.ratings.skills.safety.r).toBeGreaterThan(before)
    expect(s.p.ratings.skills.mate.r).toBe(before)
    const set = s.p.sets['practice:p2']
    serve(set, { type: 'drill', id: 'd1', drill: 'trade', fen: '', side: 'w' })
    recordFirstTry(s, set, false, now)
    expect(s.p.ratings.overall.r).toBe(after)
    solve(s, 'practice:p2', [false])
    const missed = s.p.ratings.overall.r
    expect(missed).toBeLessThan(after)
    const review = startSet(s, 'review', at(addDays(DAY, 1)))
    serve(review, review.queue!.find((i) => i.type === 'puzzle')!)
    recordFirstTry(s, review, true, at(addDays(DAY, 1)))
    expect(s.p.ratings.overall.r).toBe(missed)
  })
  it('expects about three in four at 200 points below', () => {
    expect(expected(1000, 800)).toBeCloseTo(0.76, 2)
  })
  it('follow the evidence and settle down', () => {
    let x = { r: 1000, sd: 200, n: 0 }
    for (let i = 0; i < 60; i++) x = updated(x, 1300, true)
    expect(x.r).toBeGreaterThan(1300)
    expect(x.sd).toBeLessThan(80)
  })
})

describe('reviews', () => {
  it('come back after 1, 3, 7 and 21 days, then retire', () => {
    const s = placed()
    solve(s, 'practice:p2', [false])
    let day = addDays(DAY, 1)
    for (const gap of [3, 7, 21]) {
      expect(s.p.reviews[0].due).toBe(day)
      solveReview(s, true, day)
      day = addDays(day, gap)
    }
    expect(s.p.reviews[0].due).toBe(day)
    solveReview(s, true, day)
    expect(s.p.reviews).toHaveLength(0)
  })
  it('start over when missed again', () => {
    const s = placed()
    solve(s, 'practice:p2', [false])
    solveReview(s, true, addDays(DAY, 1))
    solveReview(s, false, addDays(DAY, 4))
    expect(s.p.reviews[0]).toMatchObject({ step: 0, due: addDays(DAY, 5) })
  })
  function solveReview(s: State, right: boolean, day: string) {
    const set = startSet(s, 'review', at(day))
    expect(set.queue).toHaveLength(1)
    serve(set, set.queue![0])
    recordFirstTry(s, set, right, at(day))
  }
})

describe('the streak', () => {
  const run = (days: number[], from = { count: 0, best: 0, last: null as string | null, freezes: 0 }) =>
    days.reduce((s, d) => countDay(s, addDays('2026-01-01', d)), from)
  it('grows by one a day and earns a freeze every seventh day, two at most', () => {
    expect(run([0, 0, 1, 2]).count).toBe(3)
    expect(run([0, 1, 2, 3, 4, 5, 6])).toMatchObject({ count: 7, freezes: 1 })
    expect(run(Array.from({ length: 28 }, (_, i) => i))).toMatchObject({ count: 28, freezes: 2 })
  })
  it('spends a freeze on a missed day, and ends without one', () => {
    const seven = run([0, 1, 2, 3, 4, 5, 6])
    expect(countDay(seven, addDays('2026-01-01', 8))).toMatchObject({ count: 8, freezes: 0 })
    expect(countDay(seven, addDays('2026-01-01', 9))).toMatchObject({ count: 1 })
    expect(countDay(run([0, 1]), addDays('2026-01-01', 3)).count).toBe(1)
  })
  it('only ends tonight when nothing is done today and no freeze is left', () => {
    expect(streakNow(run([0, 1]), addDays('2026-01-01', 2))).toMatchObject({ count: 2, endsTonight: true })
    expect(streakNow(run([0, 1]), addDays('2026-01-01', 1)).endsTonight).toBe(false)
    expect(streakNow(run([0, 1, 2, 3, 4, 5, 6]), addDays('2026-01-01', 7))).toMatchObject({ endsTonight: false, freezes: 1 })
    expect(streakNow(run([0, 1]), addDays('2026-01-01', 5)).count).toBe(0)
  })
})

describe('the placement test', () => {
  it('deals 24 puzzles in the right mix, never one skill twice in a row', () => {
    for (let i = 0; i < 50; i++) {
      const plan = makePlan()
      expect(plan).toHaveLength(24)
      for (const k of SKILLS) expect(plan.filter((x) => x === k.id)).toHaveLength(k.inPlacement)
      expect(plan.some((x, n) => x === plan[n - 1])).toBe(false)
    }
  })
  it('starts at 1000 with a spread of 400 and moves with the answers', () => {
    expect(estimate([]).mean).toBeCloseTo(1000, -1)
    expect(estimate([]).sd).toBeGreaterThan(370)
    expect(estimate([{ rating: 1000, right: false }]).mean).toBeLessThan(850)
  })
  it('caps the rank one above chess.com and never above Rook', () => {
    expect(capRank('rook', 500)).toBe('knight')
    expect(capRank('pawn', 500)).toBe('pawn')
    expect(capRank('queen', null)).toBe('rook')
    expect(capRank('queen', 2100)).toBe('rook')
    expect(capRank('bishop', 800)).toBe('bishop')
  })
  function take(s: State, right: boolean, chesscom: number | null, when = now) {
    startPlacement(s.p, when, rng())
    const pl = s.p.placement!
    pl.chesscom = chesscom
    pl.answers = pl.plan.map((skill, i) => ({ id: `x${i}`, rating: right ? 1500 : 500, skill, right }))
  }
  it('puts lessons with a missed check question first, and opens the rest', () => {
    const s = placed()
    take(s, true, 500)
    s.p.placement!.check = writtenLessons('pawn').flatMap((l) => [
      { lesson: l.id, question: 'a', right: true },
      { lesson: l.id, question: 'b', right: l.id !== 'p5' },
    ])
    settle(s, now)
    expect(s.p.rank).toBe('knight')
    expect(s.p.firstUp).toEqual(['p5'])
    expect(nextLesson(s)).toMatchObject({ id: 'p5' })
    expect(s.p.lessons.p1.testedOutAt).toBeDefined()
    // Knight isn't written, so Pawn lessons fill the gap afterwards.
    lessonOf(s.p, 'p5').doneAt = T
    expect(nextLesson(s)!.why).toContain("Knight lessons aren’t written yet")
  })
  it('never lowers a rank on a retake, though ratings can fall', () => {
    const s = placed()
    s.p.rank = 'bishop'
    s.p.ratings.overall.r = 1400
    take(s, false, null)
    settle(s, now)
    expect(s.p.rank).toBe('bishop')
    expect(s.p.ratings.overall.r).toBeLessThan(700)
  })
  it('can be retaken after a month', () => {
    const s = placed('2026-12-01')
    const door = { to: 'placement' } as const
    s.p.placedAt = new Date(Date.now() - 29 * 864e5).toISOString()
    expect(isOpen(s, door)).toBe(false)
    s.p.placedAt = new Date(Date.now() - 31 * 864e5).toISOString()
    expect(isOpen(s, door)).toBe(true)
  })
})

describe('the path', () => {
  it('starts with lessons 1 to 3, then follows the weakest skill', () => {
    const s = placed()
    for (const id of ['p1', 'p2', 'p3']) {
      expect(nextLesson(s)!.id).toBe(id)
      lessonOf(s.p, id).doneAt = T
    }
    s.p.ratings.skills.endgame.r = 400
    expect(nextLesson(s)!.id).toBe('p7')
    s.p.ratings.skills.mate.r = 300
    expect(nextLesson(s)!.id).toBe('p5')
    // Once a lesson is under way, it stays next.
    lessonOf(s.p, 'p5').readingSeen.push('r1')
    s.p.ratings.skills.basic.r = 100
    expect(nextLesson(s)!.id).toBe('p5')
  })
  it('moves my piece up one square with each finished lesson', () => {
    const s = placed()
    const here = () => columnSquares(s, 'pawn', 0).findIndex((q) => q.state === 'here')
    expect(here()).toBe(0)
    writtenLessons('pawn').forEach((l, i) => {
      lessonOf(s.p, l.id).doneAt = at(addDays(DAY, i)).toISOString()
      expect(here()).toBe(i + 1)
    })
    expect(columnSquares(s, 'pawn', 0)[7]).toMatchObject({ top: 'exam', state: 'here' })
  })
  it('adds a refresher below 60% over the last 20 puzzles in a skill', () => {
    const s = placed()
    Object.assign(lessonOf(s.p, 'p2'), { passedAt: T, doneAt: T })
    const tries = (right: number, n = 20): Attempt[] =>
      Array.from({ length: n }, (_, i) => ({ at: T, day: DAY, kind: 'puzzle', ref: `r${i}`, right: i < right, where: 'theme:hangingPiece', skill: 'safety', rating: 700 }))
    s.attempts = tries(12)
    expect(refresherDue(s)).toBeNull()
    s.attempts = tries(11)
    expect(refresherDue(s)).toMatchObject({ skill: 'safety', lesson: 'p2', right: 11 })
    s.attempts = tries(0, 19)
    expect(refresherDue(s)).toBeNull()
    s.attempts = tries(11)
    s.p.refreshedAt.safety = 20
    expect(refresherDue(s)).toBeNull()
  })
  it('makes King only with a real 2200 US Chess rating', () => {
    const s = placed()
    s.p.rank = 'queen'
    s.p.ratings.overall.r = 2800
    unlockExam(s.p, now)
    expect(isOpen(s, { to: 'exam', rank: 'queen' })).toBe(false)
    enterUsChess(s, 2199)
    expect(s.p.rank).toBe('queen')
    enterUsChess(s, 2200)
    expect(s.p.rank).toBe('king')
  })
  it('has rank cut-offs in rising order', () => {
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].min).toBeGreaterThan(RANKS[i - 1].min)
  })
})

describe('the promotion exam', () => {
  const door = { to: 'exam', rank: 'pawn' } as const
  it('opens with the lessons done and the rating reached, and stays open', () => {
    const s = placed()
    s.p.ratings.overall.r = 1200
    unlockExam(s.p, now)
    expect(isOpen(s, door)).toBe(false)
    finishPawn(s)
    s.p.ratings.overall.r = 999
    unlockExam(s.p, now)
    expect(isOpen(s, door)).toBe(false)
    expect(nextUp(s, now).door).toEqual({ to: 'weak' })
    s.p.ratings.overall.r = 1000
    unlockExam(s.p, now)
    expect(isOpen(s, door)).toBe(true)
    s.p.ratings.overall.r = 980
    expect(isOpen(s, door)).toBe(true)
    expect(nextUp(s, now).door).toEqual(door)
  })
  function sit(questions: number, puzzles: number) {
    const s = placed()
    finishPawn(s)
    s.p.ratings.overall.r = 1010
    unlockExam(s.p, now)
    s.p.exams.pawn = {
      startedAt: T,
      phase: 'puzzles',
      questions: Array.from({ length: 5 }, (_, i) => ({ lesson: 'p1', question: `q${i}`, right: i < questions })),
    }
    solve(s, 'exam:pawn', Array.from({ length: 10 }, (_, i) => i < puzzles))
    finishExam(s, 'pawn', now)
    return s
  }
  it('passes with 4 of 5 questions and 7 of 10 puzzles', () => {
    const s = sit(4, 7)
    expect(s.p.rank).toBe('knight')
    expect(s.p.promotion).toBe('knight')
  })
  it.each([
    [3, 10],
    [5, 6],
  ])('fails with %i questions and %i puzzles, then asks for ten puzzles in two weak skills', (q, z) => {
    const s = sit(q, z)
    expect(s.p.rank).toBe('pawn')
    const first = owedSkill(s, 'pawn')!
    expect(Object.keys(s.p.exams.pawn!.owed!)).toHaveLength(EXAM.retrySkills)
    expect(nextUp(s, at(DAY)).door).toEqual({ to: 'retry', skill: first })
    paidSkill(s, 'pawn', first)
    expect(owedSkill(s, 'pawn')).not.toBeNull()
    paidSkill(s, 'pawn', owedSkill(s, 'pawn')!)
    expect(s.p.exams.pawn).toBeUndefined()
    expect(isOpen(s, door)).toBe(true)
  })
})

describe('motivation', () => {
  it('says what improved, with both numbers', () => {
    const s = placed()
    const log = (day: string, right: number, theme = 'hangingPiece') =>
      finishStage(s, { id: 'x', kind: 'theme', title: '', right, total: 10, theme }, at(day))
    log('2026-12-13', 5)
    log(DAY, 8)
    expect(improvement(s.p.sessions, DAY)).toBe('You solved 8 of 10 hanging-piece puzzles today. Last week it was 5.')
    log(DAY, 4)
    expect(improvement(s.p.sessions, DAY)).toBeNull()
    log(DAY, 9, 'mateIn1')
    expect(improvement(s.p.sessions, DAY)).toBeNull()
  })
  it('plans 15 to 20 minutes and always ends with a real game', () => {
    const s = placed()
    for (const stage of [{}, { readingDoneAt: T }, { readingDoneAt: T, passedAt: T }, { readingDoneAt: T, passedAt: T, guidedDoneAt: T }]) {
      s.p.lessons.p1 = { readingSeen: ['r1'], asked: {}, misses: {}, secondDue: [], ...stage }
      const { plan } = planToday(s, now)
      const minutes = plan.reduce((n, t) => n + t.minutes, 0)
      expect(minutes).toBeGreaterThanOrEqual(15)
      expect(minutes).toBeLessThanOrEqual(20)
      expect(plan[plan.length - 1].kind).toBe('game')
    }
  })
})
