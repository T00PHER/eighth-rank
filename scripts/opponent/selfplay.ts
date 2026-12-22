/** Two copies of the opponent play each other, to check that a higher level really is stronger. */
import { Chess, toUci, tryMove, type Move } from '../../src/lib/chess'
import { fromBook, pick, type Book, type Model } from '../../src/lib/opponent/model'
import { seeded } from '../../src/lib/random'
import { withEngines, type Engine } from '../lib/engine'

export type Result = { white: number; black: number; score: 0 | 0.5 | 1; plies: number; how: string; moves: string[] }

export async function oneGame(engine: Engine, model: Model, book: Book, white: number, black: number, seed: number, limit = 240): Promise<Result> {
  const rng = seeded(seed)
  const chess = new Chess()
  const history: Move[] = []
  const moves: string[] = []
  while (!chess.isGameOver() && moves.length < limit) {
    const level = moves.length % 2 ? black : white
    const fen = chess.fen()
    const known = fromBook(book, fen, level, rng)
    const uci = known && tryMove(new Chess(fen), known) ? known : pick(model, fen, history.slice(-2), await engine.survey(fen), level, rng, moves.length)
    const move = tryMove(chess, uci)!
    history.push(move)
    moves.push(toUci(move))
  }
  const mate = chess.isCheckmate()
  const how = mate ? 'checkmate' : chess.isStalemate() ? 'stalemate' : chess.isInsufficientMaterial() ? 'material' : chess.isDraw() ? 'repetition or 50 moves' : 'too long'
  return { white, black, score: mate ? (chess.turn() === 'w' ? 0 : 1) : 0.5, plies: moves.length, how, moves }
}

/** Plays every pair both ways round. */
export async function match(model: Model, book: Book, pairs: [number, number][], games: number, seed = 1) {
  const jobs = pairs.flatMap(([a, b], k) => Array.from({ length: games }, (_, i) => ({ a, b, white: i % 2 ? b : a, black: i % 2 ? a : b, seed: seed + k * 100003 + i })))
  const results = await withEngines(jobs, (engine, j) => oneGame(engine, model, book, j.white, j.black, j.seed))
  return pairs.map(([a, b]) => {
    const own = jobs.map((j, i) => ({ j, r: results[i] })).filter(({ j }) => j.a === a && j.b === b)
    const score = own.reduce((n, { j, r }) => n + (j.white === b ? r.score : 1 - r.score), 0) / own.length
    const ends: Record<string, number> = {}
    for (const { r } of own) ends[r.how] = (ends[r.how] ?? 0) + 1
    return { a, b, games: own.length, scoreOfB: score, plies: own.reduce((n, { r }) => n + r.plies, 0) / own.length, ends, results: own.map(({ r }) => r) }
  })
}
