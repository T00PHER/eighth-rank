/**
 * npm run simulate:placement [-- --tests 2000] [--seed 1] [--ideal]
 *
 * Sits simulated players down for the placement test and compares the result with what they are
 * really rated. It runs the app's own plan, picker and scoring on the puzzles in public/puzzles.
 *
 * Each player has a true rating between 400 and 2300 and answers by the standard Elo curve, with
 * 4% lucky guesses and 4% slips. The caps (one rank above chess.com, never above Rook) are left
 * out, because they'd hide a bad estimate.
 *
 * With --ideal, every puzzle has exactly the rating the test asks for. That needs no puzzle files
 * and shows what the method can do at best.
 */
import { existsSync, readFileSync } from 'node:fs'
import { PLACEMENT, RANKS, type SkillId } from '../src/config'
import { rankForRating, rankIndex } from '../src/lib/path'
import { estimateNow, finalRating, makePlan, PLACEMENT_COUNT } from '../src/lib/placement'
import type { Placement } from '../src/lib/progress'
import { Puzzles } from '../src/lib/puzzles'
import { seeded } from '../src/lib/random'
import { chance } from '../src/lib/rating'

const value = (flag: string, fallback: string) => {
  const at = process.argv.indexOf(flag)
  return at > 0 ? process.argv[at + 1] : fallback
}
const tests = Number(value('--tests', '2000'))
const rng = seeded(Number(value('--seed', '1')))
const ideal = process.argv.includes('--ideal')

const folder = new URL('../public/', import.meta.url)
if (!ideal && !existsSync(new URL('puzzles/index.json', folder))) {
  console.error('No puzzle files yet. Run "npm run puzzles" first, or add --ideal.')
  process.exit(1)
}
const puzzles = new Puzzles(async (path) => JSON.parse(readFileSync(new URL(path, folder), 'utf8')))

type Result = { truth: number; result: number; off: number }

async function sit(truth: number): Promise<Result> {
  const answers: Placement['answers'] = []
  const pl = { answers } as unknown as Placement
  const tried = new Set<string>()
  for (const skill of makePlan(rng)) {
    const at = estimateNow(pl).mean
    const puzzle = ideal ? { id: String(answers.length), rating: at } : await puzzles.forPlacement(skill, at, tried, rng)
    tried.add(puzzle.id)
    answers.push({ id: puzzle.id, rating: puzzle.rating, skill: skill as SkillId, right: rng() < chance(truth, puzzle.rating) })
  }
  const est = estimateNow(pl)
  const result = finalRating(est.mean, est.sd)
  return { truth, result, off: rankIndex(rankForRating(result)) - rankIndex(rankForRating(truth)) }
}

const started = Date.now()
const results: Result[] = []
for (let i = 0; i < tests; i++) results.push(await sit(400 + ((i + 0.5) * 1900) / tests))

const share = (list: Result[], test: (r: Result) => boolean) => (100 * list.filter(test).length) / list.length
const rmse = (list: Result[]) => Math.sqrt(list.reduce((n, r) => n + (r.result - r.truth) ** 2, 0) / list.length)
const bias = (list: Result[]) => list.reduce((n, r) => n + r.result - r.truth, 0) / list.length

const all = { rmse: rmse(results), within: share(results, (r) => Math.abs(r.off) <= 1), high: share(results, (r) => r.off > 0) }
console.log(
  `${tests} tests of ${PLACEMENT_COUNT} puzzles, players 400 to 2300, ${ideal ? 'ideal puzzles' : 'the app’s own puzzles'}, ${Math.round((Date.now() - started) / 1000)}s`,
)
console.log(`Start ${PLACEMENT.startRating} ± ${PLACEMENT.startSd}, result = estimate minus ${PLACEMENT.shaveSd} of its deviation\n`)
const line = (ok: boolean, text: string) => console.log(`${ok ? '✓' : '✗'} ${text}`)
line(all.rmse <= 125, `Root mean square error ${all.rmse.toFixed(1)} (at most 125)`)
line(all.within >= 98, `Within one rank ${all.within.toFixed(1)}% (at least 98%)`)
line(all.high <= 5, `Placed too high ${all.high.toFixed(1)}% (at most 5%)`)

console.log('\nTrue rank   tests   error   average miss   right rank   too high   too low')
for (const rank of RANKS) {
  const list = results.filter((r) => rankForRating(r.truth) === rank.id)
  if (!list.length) continue
  console.log(
    [
      rank.name.padEnd(9),
      String(list.length).padStart(7),
      rmse(list).toFixed(0).padStart(7),
      bias(list).toFixed(0).padStart(14),
      `${share(list, (r) => r.off === 0).toFixed(0)}%`.padStart(12),
      `${share(list, (r) => r.off > 0).toFixed(1)}%`.padStart(10),
      `${share(list, (r) => r.off < 0).toFixed(0)}%`.padStart(9),
    ].join(' '),
  )
}
process.exit(all.rmse <= 125 && all.within >= 98 && all.high <= 5 ? 0 : 1)
