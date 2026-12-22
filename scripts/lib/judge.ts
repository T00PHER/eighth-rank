/**
 * How a position is judged, for the content checker and the generators.
 *
 * SPEC.md: accept every move within 200 centipawns of the best. If any other move falls
 * between 200 and 300, the position is unclear and can't be used. If the task is
 * checkmate, only checkmate counts.
 */
import { DEPTH, JUDGE } from '../../src/config'
import { Chess, legalUci, matingMoves, tryMove } from '../../src/lib/chess'
import type { Engine, Line } from './engine'

export type Verdict = {
  legal: number
  best: number
  accept: string[]
  /** Moves 200 to 300 behind. Any of these makes the position unusable. */
  unclear: string[]
  lines: Line[]
}

/**
 * Finds the accepted moves at full depth. The engine returns moves in order, so once one
 * move is more than 300 behind, every move after it is too. Asking for a few lines at a
 * time therefore proves the same thing as asking for all of them, in a fraction of the time.
 */
export async function judge(engine: Engine, fen: string, expected = 3, depth = DEPTH.checker): Promise<Verdict> {
  const legal = legalUci(fen).length
  let ask = Math.min(legal, Math.max(2, expected + 1))
  for (;;) {
    const lines = await engine.analyse(fen, { multipv: ask, depth })
    const best = lines[0].cp
    const last = lines[lines.length - 1]
    if (lines.length >= legal || best - last.cp > JUDGE.unclear) {
      return {
        legal,
        best,
        accept: lines.filter((l) => best - l.cp <= JUDGE.accept).map((l) => l.move),
        unclear: lines.filter((l) => best - l.cp > JUDGE.accept && best - l.cp <= JUDGE.unclear).map((l) => l.move),
        lines,
      }
    }
    ask = Math.min(legal, ask * 2)
  }
}

export type Reply = { loss: number; pv: string }

/**
 * For every wrong move: how many centipawns it costs and the line that follows, opponent's
 * best reply first. The engine keeps its memory from one move to the next, which is much
 * faster. Moves are tried in a fixed order, so a rerun still gives the same table.
 */
export async function replies(engine: Engine, fen: string, wrong: string[], best: number, depth = DEPTH.checker) {
  const out: Record<string, Reply> = {}
  let first = true
  for (const uci of [...wrong].sort()) {
    const chess = new Chess(fen)
    if (!tryMove(chess, uci)) throw new Error(`${uci} is illegal in ${fen}`)
    if (chess.isGameOver()) {
      out[uci] = { loss: Math.round(best), pv: '' }
      continue
    }
    const [line] = await engine.analyse(chess.fen(), { depth, keepHash: !first })
    first = false
    out[uci] = { loss: Math.round(best + line.cp), pv: line.pv.slice(0, 5).join(' ') }
  }
  return out
}

export const wrongMoves = (fen: string, accept: string[]) => legalUci(fen).filter((u) => !accept.includes(u))

export { matingMoves }
