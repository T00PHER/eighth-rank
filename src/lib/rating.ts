/** Ratings on Lichess's puzzle scale. Never call one a chess.com rating. */
import { PLACEMENT, RATING, type SkillId } from '../config'
import { dayOf } from './dates'
import type { Progress, Rating } from './progress'

/** The Elo curve: the chance that a player rated `r` solves a puzzle rated `b`. */
export const expected = (r: number, b: number) => 1 / (1 + 10 ** ((b - r) / 400))

/** The same with room for a lucky guess and a slip, as the placement test uses it. */
export const chance = (r: number, b: number) =>
  PLACEMENT.luckyGuess + (1 - PLACEMENT.luckyGuess - PLACEMENT.slip) * expected(r, b)

/** Wide enough on both sides that an untouched estimate sits exactly on the starting rating. */
const GRID = Array.from({ length: 421 }, (_, i) => i * 10 - 800)

export type Estimate = { mean: number; sd: number; low: number; high: number }

/** Bayes over a grid of ratings: start from a bell curve, then weigh in every answer. */
export function estimate(
  answers: { rating: number; right: boolean }[],
  mean: number = PLACEMENT.startRating,
  sd: number = PLACEMENT.startSd,
): Estimate {
  const weights = GRID.map((r) => {
    let log = -((r - mean) ** 2) / (2 * sd * sd)
    for (const a of answers) {
      const c = chance(r, a.rating)
      log += Math.log(a.right ? c : 1 - c)
    }
    return log
  })
  const top = Math.max(...weights)
  const probs = weights.map((w) => Math.exp(w - top))
  const total = probs.reduce((a, b) => a + b, 0)
  let m = 0
  for (let i = 0; i < GRID.length; i++) m += (GRID[i] * probs[i]) / total
  let v = 0
  for (let i = 0; i < GRID.length; i++) v += ((GRID[i] - m) ** 2 * probs[i]) / total
  const at = (q: number) => {
    let sum = 0
    for (let i = 0; i < GRID.length; i++) {
      sum += probs[i] / total
      if (sum >= q) return GRID[i]
    }
    return GRID[GRID.length - 1]
  }
  return { mean: m, sd: Math.sqrt(v), low: at(0.1), high: at(0.9) }
}

/** One rated puzzle. The step shrinks as the rating settles, down to a floor so it can still move. */
export function updated(x: Rating, puzzle: number, right: boolean): Rating {
  const q = Math.LN10 / 400
  const e = expected(x.r, puzzle)
  const variance = 1 / (1 / x.sd ** 2 + q * q * e * (1 - e))
  const r = x.r + variance * q * ((right ? 1 : 0) - e)
  return {
    r: Math.min(RATING.max, Math.max(RATING.min, r)),
    sd: Math.max(RATING.floor, Math.sqrt(variance)),
    n: x.n + 1,
  }
}

/** Counts my first try at a Lichess puzzle. Nothing else changes a rating. */
export function ratePuzzle(p: Progress, skill: SkillId, puzzle: number, right: boolean, now: Date) {
  p.ratings.overall = updated(p.ratings.overall, puzzle, right)
  p.ratings.skills[skill] = updated(p.ratings.skills[skill], puzzle, right)
  p.ratings.early = false
  logRating(p, now)
}

export function logRating(p: Progress, now: Date) {
  const day = dayOf(now)
  const overall = Math.round(p.ratings.overall.r)
  const last = p.ratingLog[p.ratingLog.length - 1]
  if (last?.day === day) last.overall = overall
  else p.ratingLog.push({ day, overall })
}
