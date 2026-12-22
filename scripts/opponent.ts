/**
 * npm run opponent -- <step>
 *
 * Builds Otto, the opponent, from real games. Steps, in order:
 *   games [file or address]   downloads the first part of last month's Lichess games
 *   book                      counts the opening moves people play, into public/opponent/openings.json
 *   examples [seconds]        asks the engine about every legal move in sampled positions
 *   fit                       fits the weights, into public/opponent/model.json
 *   report                    compares the model with people on games it never saw
 *   play [games]              plays levels against each other
 *   prior                     writes the hand-set starting weights, for when there are no games yet
 *
 * With no step, it runs all of them.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FEATURES } from '../src/lib/opponent/features'
import type { Book, Model } from '../src/lib/opponent/model'
import { makeBook } from './opponent/book'
import { Data, fit, startWeights, toModel } from './opponent/fit'
import { fetchGames, gamesMonth, loadGames, type Played } from './opponent/games'
import { examples, looksOf, surveyAll, surveyPart } from './opponent/positions'
import { LEVELS } from './opponent/prior'
import { report, type Test } from './opponent/report'
import { match } from './opponent/selfplay'
import { openings } from './lib/source'

const OUT = fileURLToPath(new URL('../public/opponent/', import.meta.url))
const [step = 'all', ...args] = process.argv.slice(2)
const wants = (name: string) => step === name || step === 'all'

const write = (name: string, value: unknown) => {
  mkdirSync(OUT, { recursive: true })
  writeFileSync(`${OUT}${name}.json`, JSON.stringify(value) + '\n')
}
const read = <T>(name: string) => JSON.parse(readFileSync(`${OUT}${name}.json`, 'utf8')) as T

/** Every seventh game is kept out of the fit, for the report. */
const heldOut = (game: number) => game % 7 === 0

function gather() {
  const train = new Data()
  const tests: Test[] = []
  for (const e of examples()) {
    const l = looksOf(e)
    if (!l) continue
    if (heldOut(e.game)) tests.push({ rating: e.rating, looks: l.looks, chosen: l.chosen })
    else train.add(l.looks, l.chosen, e.rating)
  }
  return { train: train.pack(), tests }
}

if (step === 'part') {
  await surveyPart(Number(args[0]), Number(args[1]), Number(args[2]))
  process.exit(0)
}

if (step === 'prior') {
  write('model', toModel(startWeights(), FEATURES, ''))
  const games: Played[] = [...openings().values()].flatMap((moves) => LEVELS.map((n) => ({ w: n, b: n, moves, clocks: [] })))
  // Eight copies of each line, so every one of them clears the book's bar.
  write('openings', makeBook(Array.from({ length: 8 }, () => games).flat()))
  process.exit(0)
}

if (wants('games')) await fetchGames(step === 'games' ? args[0] : undefined)
if (wants('book')) write('openings', makeBook(loadGames()))
if (wants('examples')) await surveyAll(Number(args[0] ?? 600))
if (wants('fit')) {
  const { train, tests } = gather()
  console.log(`${train.size} moves to learn from, ${tests.length} kept back`)
  const began = Date.now()
  const w = fit(train, 200, (i, f) => i % 20 === 0 && console.log(`  round ${i}: ${f.toFixed(4)}`))
  console.log(`  ${Math.round((Date.now() - began) / 1000)}s`)
  const model = toModel(w, FEATURES, `${train.size.toLocaleString('en')} moves from rated rapid games, ${gamesMonth()}`)
  write('model', model)
  if (step === 'fit') console.log(report(model, tests, BANDS()))
}
if (wants('report')) console.log(report(read<Model>('model'), gather().tests, BANDS()))
if (wants('play')) {
  const model = read<Model>('model')
  const book = existsSync(`${OUT}openings.json`) ? read<Book>('openings') : { levels: LEVELS, positions: {} }
  const rows = await match(model, book, [[800, 1000], [1000, 1200], [1200, 1400], [1000, 1400]], Number(args[0] ?? 40))
  for (const r of rows)
    console.log(`${r.b} scored ${(100 * r.scoreOfB).toFixed(0)}% against ${r.a} (${r.games} games, ${Math.round(r.plies / 2)} moves on average; ${Object.entries(r.ends).map(([k, n]) => `${k} ${n}`).join(', ')})`)
}
process.exit(0)

function BANDS(): [number, number][] {
  return [[600, 900], [900, 1100], [1100, 1300], [1300, 1500], [1500, 1700], [1700, 1900], [1900, 2200]]
}
