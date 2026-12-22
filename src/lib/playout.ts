/** Play-outs: finishing a won ending against the engine. A stalemate or a lost piece is a miss. */
import type { Side } from '../content/types'
import { Chess, SQUARES, tryMove, type Square } from './chess'
import { oneOf, type Rng } from './random'

/** Moves I get before the attempt counts as a miss. The 50-move rule would end it anyway. */
export const PLAYOUT_LIMIT = 50

/**
 * King and queen, or king and two rooks, against a lone king, on random squares with my move.
 * chess.js throws out illegal boards. Skipped too: boards where the game ends at once or
 * where a piece can be taken straight away.
 */
export function randomEnding(pieces: 'queen' | 'rooks', rng: Rng): { fen: string; side: Side } {
  for (;;) {
    const side: Side = rng() < 0.5 ? 'w' : 'b'
    const foe: Side = side === 'w' ? 'b' : 'w'
    const chess = new Chess()
    chess.clear()
    const free = new Set<Square>(SQUARES)
    const place = (type: 'k' | 'q' | 'r', color: Side) => {
      const sq = oneOf([...free], rng)
      free.delete(sq)
      chess.put({ type, color }, sq)
      return sq
    }
    place('k', side)
    const king = place('k', foe)
    const mine = pieces === 'queen' ? [place('q', side)] : [place('r', side), place('r', side)]
    const fen = chess.fen().replace(/ [wb] .*/, ` ${side} - - 0 1`)
    let ready: Chess
    try {
      ready = new Chess(fen)
    } catch {
      continue
    }
    // The side that just moved can't be in check, and my pieces start out safe.
    if (ready.isAttacked(king, side)) continue
    if (mine.some((sq) => ready.isAttacked(sq, foe) && !ready.isAttacked(sq, side))) continue
    if (ready.isGameOver() || ready.isCheck()) continue
    if (ready.moves().some((m) => m.endsWith('#'))) continue
    return { fen, side }
  }
}

export type PlayoutState = 'mine' | 'theirs' | 'mate' | 'stalemate' | 'lost' | 'limit' | 'draw'

/** Where a play-out stands after the moves so far. */
export function playoutState(fen: string, side: Side, moves: string[]): { fen: string; state: PlayoutState; last?: string } {
  const chess = new Chess(fen)
  for (const m of moves) if (!tryMove(chess, m)) throw new Error(`${m} is illegal in this play-out`)
  const last = moves[moves.length - 1]
  const now = chess.fen()
  const at = (state: PlayoutState) => ({ fen: now, state, last })
  if (chess.isCheckmate()) return at('mate')
  if (chess.isStalemate()) return at('stalemate')
  const heavy = chess
    .board()
    .flat()
    .filter((p) => p && p.color === side && (p.type === 'q' || p.type === 'r')).length
  if (heavy === 0) return at('lost')
  if (chess.isDraw()) return at('draw')
  if (Math.ceil(moves.length / 2) >= PLAYOUT_LIMIT) return at('limit')
  return at(chess.turn() === side ? 'mine' : 'theirs')
}

export const playoutOver = (s: PlayoutState) => s !== 'mine' && s !== 'theirs'

/** What went wrong, in a sentence. */
export function playoutMiss(state: PlayoutState): string {
  switch (state) {
    case 'stalemate':
      return "Stalemate. The king isn’t in check and has no legal move, so the game is a draw. Before each move, find a square the king can still go to."
    case 'lost':
      return 'The king took your last big piece, so nothing is left to give checkmate with. Keep it at least a knight’s jump away from the king.'
    case 'draw':
      return 'That’s a draw: the same position came up three times, or too little is left to give checkmate. Make every move take a row away from the king.'
    case 'limit':
      return `${PLAYOUT_LIMIT} moves without checkmate, so it counts as a draw. Push the king to the edge one row at a time.`
    default:
      return ''
  }
}
