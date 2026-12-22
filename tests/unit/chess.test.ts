import { describe, expect, it } from 'vitest'
import { fileUnder, isPlayable, practiced, readRow, toRow } from '../../scripts/lib/lichess'
import { attackedSquares, attackReason, Chess, stalemateReason, stalemateSquares, stepReason, stepsOf } from '../../src/lib/chess'
import { explainSolved, explainWrong, tradeValue } from '../../src/lib/explain'
import { playoutState, randomEnding } from '../../src/lib/playout'
import { toItem } from '../../src/lib/puzzles'
import { answerAt, judgeMove, overAfter, puzzleAt } from '../../src/lib/solve'
import { FEN, rng } from './helpers'

describe('Lichess puzzle uviK0', () => {
  const line =
    'uviK0,4r3/2p4p/5pp1/pk6/3B4/1N5P/1PP2KP1/8 w - - 6 31,d4f6 e8f8 f2e2 f8f6,1100,80,90,1000,crushing endgame pin short,https://lichess.org/x,'
  const row = readRow(line)!
  const puzzle = toItem(toRow(row), fileUnder(row.themes)!)

  it('opens with Black to move and White’s bishop on f6', () => {
    const { fen, last } = puzzleAt(puzzle)
    const chess = new Chess(fen)
    expect(chess.turn()).toBe('b')
    expect(chess.get('f6')).toEqual({ type: 'b', color: 'w' })
    expect(last).toBe('d4f6')
  })
  it('wants Rf8 first, pinning the bishop to the king', () => {
    expect(answerAt(puzzle, 0)).toBe('e8f8')
    const { fen } = puzzleAt(puzzle)
    expect(new Chess(fen).move({ from: 'e8', to: 'f8' }).san).toBe('Rf8')
    const after = new Chess(puzzleAt(puzzle, 1).fen)
    // Rook f8, bishop f6 and king f2 share the f-file with nothing between them.
    expect(after.get('f8')).toEqual({ type: 'r', color: 'b' })
    expect(after.get('f2')).toEqual({ type: 'k', color: 'w' })
    for (const sq of ['f7', 'f5', 'f4', 'f3'] as const) expect(after.get(sq)).toBeUndefined()
    after.remove('f6')
    expect(after.isAttacked('f2', 'b')).toBe(true)
  })
  it('is right, continues, and ends with the bishop won', () => {
    expect(judgeMove(puzzle, 0, 'e8f8')).toBe('right')
    expect(overAfter(puzzle, 0, 'e8f8')).toBe(false)
    expect(judgeMove(puzzle, 0, 'e8e6')).toBe('wrong')
    expect(overAfter(puzzle, 2, 'f8f6')).toBe(true)
    expect(isPlayable(row)).toBe(true)
    expect(explainSolved(puzzleAt(puzzle).fen, puzzle.moves.slice(1))).toBe('Those moves put you 3 points ahead of where you started.')
  })
  it('is filed under the first skill that matches', () => {
    expect(puzzle.skill).toBe('basic')
    expect(fileUnder(['pin', 'mateIn2'])).toBe('mate')
    expect(fileUnder(['mateIn1', 'hangingPiece'])).toBe('safety')
    expect(practiced(['mate', 'mateIn1', 'hangingPiece'])).toEqual(['mate', 'mateIn1'])
    expect(fileUnder(['opening', 'short'])).toBeNull()
  })
})

describe('chess facts', () => {
  it('counts any checkmate as right', () => {
    const p = { fen: '6k1/5ppp/8/8/8/8/8/RR5K b - - 0 1', moves: ['g8h8', 'a1a8'] }
    expect(judgeMove(p, 0, 'b1b8')).toBe('right')
    expect(judgeMove(p, 0, 'b1b7')).toBe('wrong')
  })
  it('says why a piece does or does not attack a square', () => {
    const fen = 'r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5'
    expect(attackReason(fen, 'd8', 'd4')).toBe("The queen on d8 can’t get to d4: the pawn on d7 is in the way.")
    expect(attackReason(fen, 'e4', 'e5')).toContain('captures only diagonally')
    expect(attackReason(fen, 'c6', 'd4')).toContain('L-shaped jump')
  })
  it('leaves a piece’s own side out of what it attacks', () => {
    expect(attackedSquares(new Chess().fen(), 'b1').sort()).toEqual(['a3', 'c3'])
    expect(attackedSquares(new Chess().fen(), 'a1')).toEqual([])
    expect(attackedSquares(new Chess().fen(), 'e2').sort()).toEqual(['d3', 'f3'])
  })
  it('says where a king can still go, and why not', () => {
    // Black's king on f8, White's rooks on f7 and h7: f7 is protected, e7 and g7 are covered.
    const fen = '2r2k2/5R1R/p4pp1/8/8/P1p4P/5PPK/1r6 b - - 1 30'
    expect(stepsOf(fen, 'f8').sort()).toEqual(['e8', 'g8'])
    expect(stepReason(fen, 'f8', 'e8', 'b')).toBe('Nothing covers e8, so your king can step there.')
    expect(stepReason(fen, 'f8', 'f7', 'b')).toBe('White’s rook on h7 protects f7, so your king can’t take there.')
    expect(stepReason(fen, 'f8', 'e7', 'w')).toBe('Your rook on f7 covers e7, so he can’t step there.')
    expect(stepReason(fen, 'f8', 'd6', 'w')).toBe('d6 is too far away. A king goes one square at a time.')
    expect(stepReason(fen, 'f8', 'f8', 'w')).toBe('He is standing on f8 now.')
    // A square behind him on the line of the check is covered too.
    expect(stepReason('4k3/8/8/8/8/8/8/R3K2R b KQ - 0 1', 'e8', 'd8', 'w')).toBe('Nothing covers d8, so he can step there.')
    expect(stepReason('R3k3/8/8/8/8/8/8/4K3 b - - 0 1', 'e8', 'f8', 'w')).toBe('Your rook on a8 covers f8, so he can’t step there.')
  })
  it('says which squares give stalemate, and why not', () => {
    const fen = '8/8/8/8/6K1/3Q4/8/k7 w - - 5 67'
    expect(stalemateSquares(fen, 'd3').sort()).toEqual(['b3', 'c2'])
    expect(stalemateReason(fen, 'd3', 'c2')).toBe('With the queen on c2, he isn’t in check and has no square left.')
    expect(stalemateReason(fen, 'd3', 'd1')).toBe('On d1 the queen gives check. In a stalemate the king is never in check.')
    expect(stalemateReason(fen, 'd3', 'd4')).toBe('On d4 the queen gives check. In a stalemate the king is never in check.')
    expect(stalemateReason(fen, 'd3', 'd2')).toBe('With the queen on d2, he can still step to b1.')
    expect(stalemateReason(fen, 'd3', 'e5')).toBe('The queen can’t get from d3 to e5.')
    expect(stalemateReason(fen, 'd3', 'd3')).toBe('The queen stands on d3 now. You have to move.')
  })
  it('works out what a trade is worth', () => {
    // A rook takes a defended pawn: five points for one.
    expect(tradeValue('4k3/4p3/3p4/8/8/8/3R4/4K3 w - - 0 1', 'd2d6')).toBe(-4)
    expect(tradeValue(FEN, 'd5c3')).toBe(0)
  })
  it('describes the cost of the spec’s wrong move from the board', () => {
    const text = explainWrong({ fen: FEN, uci: 'b8c6', line: ['c4d5'], best: -24, score: -540 })
    expect(text).toBe("White answers Bxd5 and takes your knight. If your queen takes back, White’s knight on c3 takes her.")
  })
})

describe('play-outs', () => {
  it('start from legal boards with my move, nothing hanging and no quick finish', () => {
    const r = rng()
    for (let i = 0; i < 200; i++) {
      const { fen, side } = randomEnding(i % 2 ? 'queen' : 'rooks', r)
      const chess = new Chess(fen)
      expect(chess.turn()).toBe(side)
      expect(chess.isGameOver()).toBe(false)
      expect(chess.isAttacked(chess.findPiece({ type: 'k', color: side === 'w' ? 'b' : 'w' })[0], side)).toBe(false)
    }
  })
  it('tell mate, stalemate and a lost queen apart', () => {
    expect(playoutState('7k/8/5KQ1/8/8/8/8/8 w - - 0 1', 'w', ['g6g7']).state).toBe('mate')
    expect(playoutState('7k/8/5K2/8/8/8/8/5Q2 w - - 0 1', 'w', ['f1g1']).state).toBe('theirs')
    expect(playoutState('7k/8/4K3/8/8/8/8/5Q2 w - - 0 1', 'w', ['f1f7']).state).toBe('stalemate')
    expect(playoutState('7k/8/4K3/8/8/8/8/6Q1 w - - 0 1', 'w', ['g1g7', 'h8g7']).state).toBe('lost')
  })
})
