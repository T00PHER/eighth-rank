/**
 * A small, fast board for the opponent: who attacks a square, and what a chain of captures wins.
 *
 * chess.js stays the judge of what's legal. This only answers "what does it look like at a
 * glance", thousands of times per move, which chess.js is too slow for on a phone. Pins are
 * ignored on purpose, the way a quick look ignores them.
 */
import { PIECE_VALUES, type Color, type PieceSymbol } from '../chess'

/** 1 to 6 for White's pawn, knight, bishop, rook, queen and king. Negative for Black. 0 is empty. */
export type Cells = Int8Array

const ORDER: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k']
const VALUE = [0, ...ORDER.map((p) => PIECE_VALUES[p])]
export const PAWN = 1
export const KNIGHT = 2
export const BISHOP = 3
export const ROOK = 4
export const QUEEN = 5
export const KING = 6

/** a1 is 0, b1 is 1, h8 is 63. */
export const cell = (sq: string) => (Number(sq[1]) - 1) * 8 + sq.charCodeAt(0) - 97
export const nameOf = (i: number) => String.fromCharCode(97 + (i & 7)) + ((i >> 3) + 1)
export const sign = (c: Color) => (c === 'w' ? 1 : -1)
export const worth = (code: number) => VALUE[Math.abs(code)]
export const codeOf = (p: PieceSymbol) => ORDER.indexOf(p) + 1

export function read(fen: string): Cells {
  const cells = new Int8Array(64)
  let i = 56
  for (const ch of fen.split(' ')[0]) {
    if (ch === '/') i -= 16
    else if (ch >= '1' && ch <= '8') i += Number(ch)
    else {
      const lower = ch.toLowerCase() as PieceSymbol
      cells[i++] = codeOf(lower) * (ch === lower ? -1 : 1)
    }
  }
  return cells
}

/** The opposite of `read`: the first part of a FEN. */
export function write(cells: Cells): string {
  const rows: string[] = []
  for (let r = 7; r >= 0; r--) {
    const row = [...cells.slice(r * 8, r * 8 + 8)].map((p) => (p > 0 ? ORDER[p - 1].toUpperCase() : p < 0 ? ORDER[-p - 1] : '1'))
    rows.push(row.join('').replace(/1+/g, (gap) => String(gap.length)))
  }
  return rows.join('/')
}

/** Plays a legal move and returns the new board. */
export function moved(cells: Cells, uci: string): Cells {
  const next = cells.slice()
  const from = cell(uci)
  const to = cell(uci.slice(2))
  const p = next[from]
  const kind = Math.abs(p)
  next[from] = 0
  // En passant: a pawn that moves diagonally onto an empty square.
  if (kind === PAWN && (from & 7) !== (to & 7) && !next[to]) next[(from & 56) | (to & 7)] = 0
  if (kind === KING && Math.abs((to & 7) - (from & 7)) === 2) {
    const right = (to & 7) === 6
    const rook = (from & 56) | (right ? 7 : 0)
    next[(from & 56) | (right ? 5 : 3)] = next[rook]
    next[rook] = 0
  }
  next[to] = uci[4] ? codeOf(uci[4] as PieceSymbol) * Math.sign(p) : p
  return next
}

const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
const LINES = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/** Calls `found` with every square of one color (1 or -1) that attacks a square. */
function eachAttacker(cells: Cells, sq: number, color: number, found: (from: number) => void) {
  const f = sq & 7
  const r = sq >> 3
  for (const d of [-1, 1]) {
    const pf = f + d
    const pr = r - color
    if (pf >= 0 && pf < 8 && pr >= 0 && pr < 8 && cells[pr * 8 + pf] === color * PAWN) found(pr * 8 + pf)
  }
  for (const [df, dr] of KNIGHT_STEPS) {
    const nf = f + df
    const nr = r + dr
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && cells[nr * 8 + nf] === color * KNIGHT) found(nr * 8 + nf)
  }
  for (let k = 0; k < 8; k++) {
    const [df, dr] = LINES[k]
    let nf = f + df
    let nr = r + dr
    let step = 1
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = cells[nr * 8 + nf]
      if (p) {
        const kind = p * color
        if (kind === QUEEN || kind === (k < 4 ? ROOK : BISHOP) || (kind === KING && step === 1)) found(nr * 8 + nf)
        break
      }
      nf += df
      nr += dr
      step++
    }
  }
}

export function attackersOf(cells: Cells, sq: number, color: number): number[] {
  const out: number[] = []
  eachAttacker(cells, sq, color, (from) => out.push(from))
  return out
}

export function attacks(cells: Cells, sq: number, color: number): boolean {
  let any = false
  eachAttacker(cells, sq, color, () => {
    any = true
  })
  return any
}

/** The cheapest piece that attacks a square, or -1. The king goes last. */
export function cheapest(cells: Cells, sq: number, color: number): number {
  let best = -1
  let least = 99
  eachAttacker(cells, sq, color, (from) => {
    const kind = Math.abs(cells[from])
    if (kind < least) {
      least = kind
      best = from
    }
  })
  return best
}

/**
 * What one side wins by starting to capture on a square, in points, if both sides always take with
 * their cheapest piece and stop when it no longer pays.
 */
export function wins(cells: Cells, sq: number, color: number): number {
  const target = cells[sq]
  if (!target) return 0
  const from = cheapest(cells, sq, color)
  if (from < 0) return 0
  const piece = cells[from]
  if (Math.abs(piece) === KING && attacks(cells, sq, -color)) {
    // A king can't take what's defended. Its own shadow may hide the defender, so look again.
    return 0
  }
  cells[from] = 0
  cells[sq] = piece
  const gain = worth(target) - wins(cells, sq, -color)
  cells[from] = piece
  cells[sq] = target
  return Math.max(0, gain)
}

/** Every piece and pawn of one color that the other side could win something from, and how much. */
export function loose(cells: Cells, owner: number): Map<number, number> {
  const out = new Map<number, number>()
  for (let i = 0; i < 64; i++) {
    const p = cells[i] * owner
    if (p <= 0 || p === KING) continue
    const n = wins(cells, i, -owner)
    if (n > 0) out.set(i, n)
  }
  return out
}
