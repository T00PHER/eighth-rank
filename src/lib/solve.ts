/**
 * Playing through a Lichess puzzle.
 *
 * The position in the file is from before the opponent's move. The first move in the list is
 * theirs: it's played first, and my answer is the second. Each step has one right move, with one
 * exception: any move that gives checkmate counts.
 */
import type { Side } from '../content/types'
import { Chess, playUci, tryMove } from './chess'
import type { PuzzleItem } from './progress'

type Puzzle = Pick<PuzzleItem, 'fen' | 'moves'>

/** The board after the opponent's first move and `step` more moves of the solution. */
export function puzzleAt(p: Puzzle, step = 0): { fen: string; last: string } {
  const chess = new Chess(p.fen)
  for (const uci of p.moves.slice(0, 1 + step)) if (!tryMove(chess, uci)) throw new Error(`${uci} is illegal in this puzzle`)
  return { fen: chess.fen(), last: p.moves[step] }
}

export const puzzleSide = (p: Puzzle) => puzzleAt(p).fen.split(' ')[1] as Side

/** The move that solves this step. */
export const answerAt = (p: Puzzle, step: number) => p.moves[1 + step]

/** How many moves I have to find. */
export const movesToFind = (p: Puzzle) => Math.floor(p.moves.length / 2)

export function judgeMove(p: Puzzle, step: number, uci: string): 'right' | 'wrong' {
  if (uci === answerAt(p, step)) return 'right'
  const played = playUci(puzzleAt(p, step).fen, uci)
  return played?.move.san.endsWith('#') ? 'right' : 'wrong'
}

/** After a right move at `step`: whether the puzzle is over. A checkmate always ends it. */
export function overAfter(p: Puzzle, step: number, uci: string) {
  return step + 2 >= p.moves.length || uci !== answerAt(p, step)
}
