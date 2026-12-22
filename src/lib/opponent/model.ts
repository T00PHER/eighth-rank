/**
 * How the opponent picks a move.
 *
 * It doesn't look for the best move. It scores every legal move the way players at one rating
 * have scored them in real games, turns the scores into chances and draws one. So it takes most
 * free pieces and misses some, sees one-move threats more often than two-move ones, and hangs a
 * piece about as often as a person at that rating does.
 *
 * The weights were fitted by scripts/opponent.ts to rated games from the Lichess database (CC0).
 */
import type { Move } from '../chess'
import type { Rng } from '../random'
import { COUNT, look, type Look, type SurveyLine } from './features'

export type Model = {
  /** The Lichess rapid ratings the weights were fitted at. In between, weights are blended. */
  levels: number[]
  features: string[]
  /** One row of weights for each level. */
  weights: number[][]
  /** Where each kind of piece likes to go before the ending. The same at every level. */
  spots: number[]
  /** Where the numbers came from, for the About screen and for anyone reading the file. */
  source: string
}

/** Opening moves people at a level really played: position, then move and count. */
export type Book = { levels: number[]; positions: Record<string, Record<string, number[]>> }

/** The two fitted levels around a rating, and how much each counts. */
export function blend(levels: number[], level: number): [index: number, share: number][] {
  if (level <= levels[0]) return [[0, 1]]
  const top = levels.length - 1
  if (level >= levels[top]) return [[top, 1]]
  const i = levels.findIndex((l) => l > level) - 1
  const share = (level - levels[i]) / (levels[i + 1] - levels[i])
  return [
    [i, 1 - share],
    [i + 1, share],
  ]
}

export function weightsAt(model: Pick<Model, 'levels' | 'weights'>, level: number): Float64Array {
  const w = new Float64Array(COUNT)
  for (const [i, share] of blend(model.levels, level)) model.weights[i].forEach((v, k) => (w[k] += v * share))
  return w
}

/** Turns scores into chances that add up to 1. */
export function chancesOf(looks: Look[], w: ArrayLike<number>, spots: ArrayLike<number>): number[] {
  const scores = looks.map(({ x, spot }) => {
    let sum = spot < 0 ? 0 : spots[spot]
    for (let k = 0; k < COUNT; k++) if (x[k]) sum += x[k] * w[k]
    return sum
  })
  const top = Math.max(...scores)
  const raw = scores.map((s) => Math.exp(s - top))
  const total = raw.reduce((a, b) => a + b, 0)
  return raw.map((r) => r / total)
}

export function draw(weights: number[], rng: Rng): number {
  let left = rng() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]
    if (left < 0) return i
  }
  return weights.length - 1
}

/** The opening position as a key: board, side to move, castling. Move counters don't matter. */
export const bookKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

/** An opening move people at this level played here, or null once the game leaves the book. */
export function fromBook(book: Book, fen: string, level: number, rng: Rng): string | null {
  const moves = book.positions[bookKey(fen)]
  if (!moves) return null
  const mix = blend(book.levels, level)
  const names = Object.keys(moves)
  const counts = names.map((m) => mix.reduce((n, [i, share]) => n + share * (moves[m][i] ?? 0), 0))
  if (counts.reduce((a, b) => a + b, 0) <= 0) return null
  return names[draw(counts, rng)]
}

/** One move for the opponent. `history` needs only the last two moves; `ply` counts all of them. */
export function pick(model: Model, fen: string, history: Move[], survey: SurveyLine[], level: number, rng: Rng, ply: number): string {
  const looks = look(fen, history, survey, ply)
  return looks[draw(chancesOf(looks, weightsAt(model, level), model.spots), rng)].uci
}
