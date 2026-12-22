/** Counts the opening moves people really play at each level. */
import { Chess, toUci } from '../../src/lib/chess'
import { blend, bookKey, type Book } from '../../src/lib/opponent/model'
import type { Played } from './games'
import { LEVELS } from './prior'

/** How far the book goes, and how often a position or a move has to turn up to be in it. */
export const BOOK = { plies: 12, minGames: 40, minMoves: 4, minShare: 0.02 }

export function makeBook(games: Played[]): Book {
  const found = new Map<string, Map<string, number[]>>()
  // The same few thousand openings come up again and again, so each line is played out only once.
  const known = new Map<string, { key: string; uci: string }>()
  for (const g of games) {
    let chess: Chess | null = null
    let line = ''
    for (let ply = 0; ply < Math.min(BOOK.plies, g.moves.length); ply++) {
      const before = line
      line += ' ' + g.moves[ply]
      let step = known.get(line)
      if (!step) {
        if (!chess) {
          chess = new Chess()
          for (const san of before.trim().split(' ').filter(Boolean)) chess.move(san)
        }
        const key = bookKey(chess.fen())
        step = { key, uci: toUci(chess.move(g.moves[ply])) }
        known.set(line, step)
      } else if (chess) chess.move(g.moves[ply])
      const moves = found.get(step.key) ?? found.set(step.key, new Map()).get(step.key)!
      const counts = moves.get(step.uci) ?? moves.set(step.uci, LEVELS.map(() => 0)).get(step.uci)!
      for (const [i, share] of blend(LEVELS, ply % 2 ? g.b : g.w)) counts[i] += share
    }
  }
  const positions: Book['positions'] = {}
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  for (const [key, moves] of found) {
    const all = sum([...moves.values()].map(sum))
    if (all < BOOK.minGames) continue
    const kept = [...moves].filter(([, c]) => sum(c) >= BOOK.minMoves && sum(c) / all >= BOOK.minShare)
    if (kept.length) positions[key] = Object.fromEntries(kept.sort((a, b) => sum(b[1]) - sum(a[1])).map(([m, c]) => [m, c.map((n) => Math.round(n))]))
  }
  return { levels: LEVELS, positions }
}
