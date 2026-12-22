/**
 * The picture of each lesson and theme: part of a board from a lesson's own reading, so no position
 * here comes from memory either. A test compares every one with the lesson it was taken from.
 */
import type { Side } from './types'

export type View = {
  fen: string
  side: Side
  arrows?: string[]
  /** Only this part of the board, from one corner square to the other, such as "c4g8". */
  part?: string
}

/** `from`: the lesson and the block of its reading. */
type Taken = View & { from: [lesson: string, block: string] }

const jump: Taken = {
  from: ['p3', 'jump'],
  fen: 'rnbqkb1r/ppp2ppp/4pn2/1N1p4/3P1B2/8/PPP1PPPP/R2QKBNR b KQkq - 1 4',
  side: 'b',
  arrows: ['b5c7', 'f4c7'],
  part: 'b4f8',
}
const three: Taken = {
  from: ['p6', 'three'],
  fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  side: 'w',
  arrows: ['e1g1', 'h1f1'],
  part: 'c1h6',
}
const climb: Taken = {
  from: ['p7', 'climb'],
  fen: '8/8/4k3/R7/1R6/8/6K1/8 w - - 11 63',
  side: 'w',
  arrows: ['a5h5', 'b4b6'],
  part: 'a3f8',
}

export const LESSON_PICTURES: Record<string, Taken> = {
  p1: {
    from: ['p1', 'jump'],
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
    side: 'b',
    arrows: ['g5f7', 'c4f7'],
    part: 'c4g8',
  },
  p2: {
    from: ['p2', 'knight'],
    fen: 'r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq - 1 5',
    side: 'w',
    arrows: ['c6d4', 'c5d4', 'd1d4'],
    part: 'b1g6',
  },
  p3: jump,
  p4: {
    from: ['p4', 'queen'],
    fen: 'r1bq1rk1/pppp1ppp/1b3n2/1B2p3/3nP3/2P2N2/PP1Q1PPP/RNB2RK1 w - - 0 8',
    side: 'w',
    arrows: ['c3d4', 'd2d4', 'e5d4'],
    part: 'b2f6',
  },
  p5: { from: ['p5', 'cage'], fen: '6k1/1q1R1ppp/8/2P1p3/1P6/2P1b1PK/r6P/8 w - - 0 34', side: 'w', arrows: ['d7d8'], part: 'd4h8' },
  p6: three,
  p7: climb,
}

export const THEME_PICTURES: Record<string, Taken> = {
  'drill-attacks': {
    from: ['p1', 'bishop'],
    fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
    side: 'w',
    arrows: ['b5c6', 'b5f1'],
    part: 'a3e7',
  },
  hangingPiece: {
    from: ['p2', 'pin'],
    fen: 'r1bqkbnr/ppp2ppp/2n5/1B1pp3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
    side: 'w',
    arrows: ['f3e5', 'b5e8'],
    part: 'b3g8',
  },
  'drill-loses': {
    from: ['p3', 'natural'],
    fen: 'r1bqkbnr/pp1npppp/2p5/8/3PN3/8/PPP1QPPP/R1B1KBNR b KQkq - 2 5',
    side: 'b',
    arrows: ['g8f6', 'e4d6'],
    part: 'd4h8',
  },
  defensiveMove: jump,
  'drill-trade': {
    from: ['p4', 'rook'],
    fen: 'r2qkb1r/pp3ppp/2n1pn2/3p1b2/3P1B2/2N1PN2/PP3PPP/1R1QKB1R b Kkq - 1 8',
    side: 'b',
    arrows: ['f5b1', 'd1b1'],
    part: 'b1f5',
  },
  mateIn1: { from: ['p5', 'backed'], fen: 'Q7/6k1/5q1p/8/2B5/P7/KPP2r2/8 w - - 9 55', side: 'w', arrows: ['a8g8', 'c4g8'], part: 'c3h8' },
  'drill-opening': three,
  attackingF2F7: {
    from: ['p6', 'aim'],
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    side: 'b',
    arrows: ['c4f7', 'h5f7'],
    part: 'c3h8',
  },
  'drill-stalemate': { from: ['p7', 'stuck'], fen: '7k/8/6Q1/8/8/4K3/8/8 b - - 6 82', side: 'w', part: 'c3h8' },
  'drill-playout': climb,
}

/** The wide one on Home that leads to the puzzles. */
export const PUZZLES_PICTURE: Taken = { ...LESSON_PICTURES.p5, part: 'c6h8' }
