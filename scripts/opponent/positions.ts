/**
 * Turns games into examples: one position, what the engine says about every legal move, and the
 * move the player chose. The engine part is slow, so it's saved and never done twice.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Chess, toUci, type Move } from '../../src/lib/chess'
import { look, type Look, type SurveyLine } from '../../src/lib/opponent/features'
import { seeded } from '../../src/lib/random'
import { Engine } from '../lib/engine'
import { DIR, loadGames, type Played } from './games'

export type Example = {
  /** The number of the game, so one game never lands on both sides of the test. */
  game: number
  rating: number
  ply: number
  /** The position two moves earlier, and those two moves. */
  before: string
  last: string[]
  survey: SurveyLine[]
  played: string
}

/** Moves made with less than this on the clock say more about the clock than about the player. */
const MIN_SECONDS = 30
const PER_GAME = 2

/** Picks positions from a game: any move from the second on, for either player. */
function choose(g: Played, n: number): number[] {
  const rng = seeded(n * 7919 + 17)
  const open = g.moves.map((_, i) => i).filter((i) => i >= 2 && (g.clocks[i] ?? 999) >= MIN_SECONDS)
  const out: number[] = []
  while (out.length < PER_GAME && open.length) out.push(open.splice(Math.floor(rng() * open.length), 1)[0])
  return out.sort((a, b) => a - b)
}

const partFile = (part: number) => `${DIR}examples-${part}.jsonl`

/**
 * The order games are looked at: one from every 100-point band in turn. The file fills up with
 * middling players first, and the levels a beginner meets would run short.
 */
function inTurn(games: Played[]): number[] {
  const seen = new Map<number, number>()
  return games
    .map((g, n) => {
      const band = Math.floor((g.w + g.b) / 200)
      const turn = seen.get(band) ?? 0
      seen.set(band, turn + 1)
      return { n, band, turn }
    })
    .sort((a, b) => a.turn - b.turn || a.band - b.band)
    .map(({ n }) => n)
}

/** One share of the work: every `of`-th game in turn, leaving out the ones an earlier run did. */
export async function surveyPart(part: number, of: number, seconds: number) {
  const file = partFile(part)
  if (!existsSync(file)) writeFileSync(file, '')
  const done = new Set<number>()
  for (const e of examples(of)) done.add(e.game)
  const games = loadGames()
  const order = inTurn(games)
  const engine = await new Engine().init()
  const until = Date.now() + seconds * 1000
  for (let i = part; i < order.length && Date.now() < until; i += of) {
    const n = order[i]
    if (done.has(n)) continue
    const g = games[n]
    const wanted = choose(g, n)
    if (!wanted.length) continue
    const chess = new Chess()
    const fens = [chess.fen()]
    const made: Move[] = []
    try {
      for (const san of g.moves.slice(0, wanted[wanted.length - 1] + 1)) {
        made.push(chess.move(san))
        fens.push(chess.fen())
      }
    } catch {
      continue
    }
    let rows = ''
    for (const ply of wanted) {
      const example: Example = {
        game: n,
        rating: ply % 2 ? g.b : g.w,
        ply,
        before: fens[ply - 2],
        last: made.slice(ply - 2, ply).map(toUci),
        survey: await engine.survey(fens[ply]),
        played: toUci(made[ply]),
      }
      rows += JSON.stringify(example) + '\n'
    }
    appendFileSync(file, rows)
  }
  engine.quit()
}

/** Runs the parts side by side, each with its own engine. */
export async function surveyAll(seconds: number, parts = 4) {
  const script = fileURLToPath(new URL('../opponent.ts', import.meta.url))
  await Promise.all(
    Array.from(
      { length: parts },
      (_, i) =>
        new Promise<void>((resolve, reject) => {
          const child = spawn('npx', ['tsx', script, 'part', String(i), String(parts), String(seconds)], { stdio: 'inherit' })
          child.on('exit', (code) => (code ? reject(new Error(`Part ${i} stopped with ${code}`)) : resolve()))
        }),
    ),
  )
}

export function* examples(parts = 4): Generator<Example> {
  for (let i = 0; i < parts; i++) {
    if (!existsSync(partFile(i))) continue
    const text = readFileSync(partFile(i), 'utf8')
    // Another part may be in the middle of writing its last line.
    for (const line of text.slice(0, text.lastIndexOf('\n') + 1).split('\n')) if (line) yield JSON.parse(line) as Example
  }
}

/** Plays the last two moves again and describes every legal move. */
export function looksOf(e: Example): { fen: string; looks: Look[]; chosen: number } | null {
  const chess = new Chess(e.before)
  const history = e.last.map((u) => chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }))
  const looks = look(chess.fen(), history, e.survey, e.ply)
  const chosen = looks.findIndex((l) => l.uci === e.played)
  return chosen < 0 ? null : { fen: chess.fen(), looks, chosen }
}
