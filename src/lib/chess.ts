/** Chess facts, all worked out by chess.js. The app and the content checker share this file. */
import { Chess, SQUARES, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export type { Color, Move, PieceSymbol, Square }
export { Chess, SQUARES }

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

/** What the pieces are worth. The king has no price. */
export const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export const COLOR_NAMES: Record<Color, string> = { w: 'White', b: 'Black' }

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

export const turnOf = (fen: string) => fen.split(' ')[1] as Color

/** The board part of a FEN: two positions with the same pieces on the same squares match. */
export const boardOf = (fen: string) => fen.split(' ')[0]

export const toUci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

export const fromUci = (uci: string) => ({
  from: uci.slice(0, 2) as Square,
  to: uci.slice(2, 4) as Square,
  promotion: uci[4] as PieceSymbol | undefined,
})

/** Plays a move and returns it, or null when it's illegal. chess.js itself throws. */
export function tryMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move(fromUci(uci))
  } catch {
    return null
  }
}

export function playUci(fen: string, uci: string): { fen: string; move: Move } | null {
  const chess = new Chess(fen)
  const move = tryMove(chess, uci)
  return move && { fen: chess.fen(), move }
}

export const legalUci = (fen: string) => new Chess(fen).moves({ verbose: true }).map(toUci)

/** Every move that gives checkmate. The short form of the move list is much faster, so it goes first. */
export function matingMoves(fen: string): string[] {
  const chess = new Chess(fen)
  if (!chess.moves().some((m) => m.endsWith('#'))) return []
  return chess
    .moves({ verbose: true })
    .filter((m) => m.san.endsWith('#'))
    .map(toUci)
}

/** Legal captures on a square, cheapest piece first. */
export function takersOf(chess: Chess, square: Square): Square[] {
  if (!chess.get(square) || chess.get(square)!.color === chess.turn()) return []
  return chess
    .attackers(square, chess.turn())
    .sort((a, b) => PIECE_VALUES[chess.get(a)!.type] - PIECE_VALUES[chess.get(b)!.type])
    .filter((from) => {
      // A king has no price, but it can only take what nobody defends, so it goes last.
      if (!tryMove(chess, from + square + (isPromotion(chess, from, square) ? 'q' : ''))) return false
      chess.undo()
      return true
    })
    .sort((a, b) => Number(chess.get(a)!.type === 'k') - Number(chess.get(b)!.type === 'k'))
}

const isPromotion = (chess: Chess, from: Square, to: Square) =>
  chess.get(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')

/** Every square a piece bears on, including squares held by its own side. */
export function controls(chess: Chess, from: Square): Square[] {
  const piece = chess.get(from)
  if (!piece) return []
  return SQUARES.filter((s) => s !== from && chess.attackers(s, piece.color).includes(from))
}

/** Every square a piece attacks: empty squares and enemy pieces. Its own pieces don't count. */
export function attackedSquares(fen: string, from: Square): Square[] {
  const chess = new Chess(fen)
  const piece = chess.get(from)
  if (!piece) return []
  return controls(chess, from).filter((s) => chess.get(s)?.color !== piece.color)
}

/** Enemy pieces and pawns that one piece attacks. */
export function targetsOf(fen: string, from: Square): Square[] {
  const chess = new Chess(fen)
  return attackedSquares(fen, from).filter((s) => chess.get(s))
}

/** Every piece and pawn of one color that the other side attacks. */
export function hitPieces(fen: string, color: Color): Square[] {
  const chess = new Chess(fen)
  return SQUARES.filter((s) => chess.get(s)?.color === color && chess.attackers(s, color === 'w' ? 'b' : 'w').length > 0)
}

/** Pieces that nothing of their own color defends. Pawns and the king are left out. */
export function undefendedPieces(fen: string, color: Color): Square[] {
  const chess = new Chess(fen)
  return SQUARES.filter((s) => {
    const p = chess.get(s)
    return p?.color === color && p.type !== 'p' && p.type !== 'k' && chess.attackers(s, color).length === 0
  })
}

/** Every square the piece on `from` can legally go to, for the side to move. */
export const stepsOf = (fen: string, from: Square) => [...new Set(new Chess(fen).moves({ square: from, verbose: true }).map((m) => m.to))]

/** Where the piece on `from` can go and leave the other side in stalemate. */
export function stalemateSquares(fen: string, from: Square): Square[] {
  const chess = new Chess(fen)
  return stepsOf(fen, from).filter((to) => {
    chess.move({ from, to, promotion: 'q' })
    const stale = chess.isStalemate()
    chess.undo()
    return stale
  })
}

export function material(chess: Chess, color: Color) {
  let sum = 0
  for (const row of chess.board()) for (const p of row) if (p?.color === color) sum += PIECE_VALUES[p.type]
  return sum
}

/** Material from one side's point of view, in points. */
export function balance(fen: string, color: Color) {
  const chess = new Chess(fen)
  return material(chess, color) - material(chess, other(color))
}

const file = (s: string) => s.charCodeAt(0) - 97
const rank = (s: string) => Number(s[1]) - 1

/** The squares strictly between two squares on a line, or null when they don't share one. */
export function between(a: string, b: string): Square[] | null {
  const df = file(b) - file(a)
  const dr = rank(b) - rank(a)
  if (df !== 0 && dr !== 0 && Math.abs(df) !== Math.abs(dr)) return null
  const steps = Math.max(Math.abs(df), Math.abs(dr))
  const out: Square[] = []
  for (let i = 1; i < steps; i++) {
    out.push((String.fromCharCode(97 + file(a) + Math.sign(df) * i) + (rank(a) + 1 + Math.sign(dr) * i)) as Square)
  }
  return out
}

/** Whether a piece of this kind could make the trip on an empty board. */
function reaches(type: PieceSymbol, color: Color, a: string, b: string) {
  const df = Math.abs(file(b) - file(a))
  const dr = Math.abs(rank(b) - rank(a))
  switch (type) {
    case 'n':
      return (df === 1 && dr === 2) || (df === 2 && dr === 1)
    case 'k':
      return Math.max(df, dr) === 1
    case 'p':
      return df === 1 && rank(b) - rank(a) === (color === 'w' ? 1 : -1)
    case 'b':
      return df === dr && df > 0
    case 'r':
      return (df === 0) !== (dr === 0)
    case 'q':
      return (df === dr && df > 0) || (df === 0) !== (dr === 0)
  }
}

export const nameAt = (chess: Chess, sq: Square) => {
  const p = chess.get(sq)
  return p ? PIECE_NAMES[p.type] : 'square'
}

/** One sentence on why the piece on `from` does or doesn't attack `target`. */
export function attackReason(fen: string, from: Square, target: Square): string {
  const chess = new Chess(fen)
  const piece = chess.get(from)
  if (!piece) return `There’s no piece on ${from}.`
  const name = PIECE_NAMES[piece.type]
  const hits = chess.attackers(target, piece.color).includes(from)
  if (hits) {
    switch (piece.type) {
      case 'n':
        return `The knight on ${from} reaches ${target} with one L-shaped jump.`
      case 'p':
        return `The pawn on ${from} captures diagonally, and ${target} is one of its two squares.`
      case 'k':
        return `The king on ${from} stands next to ${target}.`
      default: {
        const line = file(from) === file(target) ? 'file' : rank(from) === rank(target) ? 'row' : 'diagonal'
        return `The ${name} on ${from} reaches ${target} along the ${line}, with nothing in the way.`
      }
    }
  }
  if (reaches(piece.type, piece.color, from, target)) {
    const block = between(from, target)?.find((s) => chess.get(s))
    if (block) return `The ${name} on ${from} can’t get to ${target}: the ${nameAt(chess, block)} on ${block} is in the way.`
  }
  switch (piece.type) {
    case 'n':
      return `The knight on ${from} moves in an L, and no jump from there lands on ${target}.`
    case 'p':
      return file(from) === file(target)
        ? `The pawn on ${from} moves straight ahead but captures only diagonally, so it doesn’t attack ${target}.`
        : `The pawn on ${from} captures only one square diagonally forward, and that isn’t ${target}.`
    case 'k':
      return `The king on ${from} reaches only the squares right next to it.`
    case 'b':
      return `The bishop on ${from} moves only on diagonals, and ${target} isn’t on one of them.`
    case 'r':
      return `The rook on ${from} moves only in straight lines, and ${target} isn’t on one of them.`
    case 'q':
      return `No straight line or diagonal runs from the queen on ${from} to ${target}.`
  }
}

const whose = (color: Color, me: Color) => (color === me ? 'your' : `${COLOR_NAMES[color]}’s`)
const start = (s: string) => s[0].toUpperCase() + s.slice(1)

/** One sentence on why the king on `from` can or can't step to `to`. `me` is the side I'm on. */
export function stepReason(fen: string, from: Square, to: Square, me: Color): string {
  const chess = new Chess(fen)
  const king = chess.get(from)!
  const he = king.color === me ? 'your king' : 'he'
  if (to === from) return `${start(he)} is standing on ${to} now.`
  if (!reaches('k', king.color, from, to)) return `${to} is too far away. A king goes one square at a time.`
  const there = chess.get(to)
  if (there?.color === king.color) return `${start(whose(king.color, me))} own ${PIECE_NAMES[there.type]} stands on ${to}.`
  chess.remove(from)
  const by = chess.attackers(to, other(king.color))[0]
  const guard = by && `${whose(other(king.color), me)} ${nameAt(chess, by)} on ${by}`
  if (there) return guard ? `${start(guard)} protects ${to}, so ${he} can’t take there.` : `Nothing protects the ${PIECE_NAMES[there.type]} on ${to}, so ${he} can take it.`
  return guard ? `${start(guard)} covers ${to}, so ${he} can’t step there.` : `Nothing covers ${to}, so ${he} can step there.`
}

/** One sentence on why moving the piece on `from` to `to` does or doesn't give stalemate. */
export function stalemateReason(fen: string, from: Square, to: Square): string {
  const chess = new Chess(fen)
  const name = nameAt(chess, from)
  if (to === from) return `The ${name} stands on ${to} now. You have to move.`
  try {
    chess.move({ from, to, promotion: 'q' })
  } catch {
    return `The ${name} can’t get from ${from} to ${to}.`
  }
  if (chess.isStalemate()) return `With the ${name} on ${to}, he isn’t in check and has no square left.`
  if (chess.isCheckmate()) return `On ${to} the ${name} gives checkmate, and that wins.`
  if (chess.isCheck()) return `On ${to} the ${name} gives check. In a stalemate the king is never in check.`
  const out = chess.moves({ verbose: true })[0]
  if (out.piece !== 'k') return `With the ${name} on ${to}, his ${PIECE_NAMES[out.piece]} can still move.`
  return out.to === to ? `On ${to} he just takes the ${name}.` : `With the ${name} on ${to}, he can still step to ${out.to}.`
}

/** "the knight", "a knight and a pawn", and so on. */
export function listWords(items: string[]) {
  if (items.length < 2) return items.join('')
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]
}
