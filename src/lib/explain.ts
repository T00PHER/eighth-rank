/**
 * The coach's computed sentences.
 *
 * Lessons have hand-written text for the mistakes I'm likely to make. For every other move these
 * functions describe what happens on the board, using only facts from chess.js and the engine's
 * own line, so they can't claim something that isn't there.
 */
import {
  Chess,
  COLOR_NAMES,
  PIECE_NAMES,
  PIECE_VALUES,
  balance,
  other,
  takersOf,
  toUci,
  tryMove,
  turnOf,
  type Move,
  type Square,
} from './chess'

const MATE = 25000

/**
 * What the side to move gains, in points, by starting to capture on a square, if both sides
 * always take with their cheapest piece and stop when it no longer pays.
 */
export function gainOn(chess: Chess, square: Square): number {
  const from = takersOf(chess, square)[0]
  if (!from) return 0
  const m = tryMove(chess, from + square) ?? tryMove(chess, `${from}${square}q`)!
  const gain = PIECE_VALUES[m.captured!] + (m.promotion ? PIECE_VALUES[m.promotion] - 1 : 0) - gainOn(chess, square)
  chess.undo()
  return Math.max(0, gain)
}

/** What a capture wins or loses in points once every capture on that square is played out. */
export function tradeValue(fen: string, uci: string): number {
  const chess = new Chess(fen)
  const m = tryMove(chess, uci)
  if (!m?.captured) throw new Error(`${uci} isn’t a capture`)
  return PIECE_VALUES[m.captured] + (m.promotion ? PIECE_VALUES[m.promotion] - 1 : 0) - gainOn(chess, m.to)
}

const points = (n: number) => `${n} point${n === 1 ? '' : 's'}`

export type WrongMove = {
  fen: string
  uci: string
  /** The line after my move, opponent's best reply first. */
  line: string[]
  /** Centipawns for me: with the best move, and after this one. */
  best: number
  score: number
  mateTask?: boolean
  /** The right move, once the question is over and it's fine to name it. */
  answer?: string
}

/** What a wrong move costs, in a sentence or two. */
export function explainWrong({ fen, uci, line, best, score, mateTask, answer }: WrongMove): string {
  const chess = new Chess(fen)
  const mine = tryMove(chess, uci)
  if (!mine) return "That move isn’t legal."
  const foe = COLOR_NAMES[other(turnOf(fen))]
  if (chess.isStalemate())
    return `${mine.san} leaves ${foe} with no legal move and not in check. That’s stalemate, so the game is a draw.`
  if (chess.isDraw()) return `After ${mine.san} the game is a draw.`
  const reply = line[0] ? tryMove(chess, line[0]) : null
  if (!reply) return `${mine.san} isn’t it.`
  const replier = PIECE_NAMES[reply.piece]
  const taken = reply.captured && PIECE_NAMES[reply.captured]

  if (mateTask) {
    if (!mine.san.endsWith('+')) {
      const end = chess.isCheckmate() ? ` ${foe} plays ${reply.san}, and it’s you who gets checkmated.` : ` ${foe} is free to play ${reply.san}.`
      return `${mine.san} isn’t check, so it can’t be checkmate.${end}`
    }
    if (reply.captured && reply.to === mine.to)
      return reply.piece === 'k'
        ? `${mine.san} is check, but the king takes your ${taken} on ${reply.to}.`
        : `${mine.san} is check, but ${foe}’s ${replier} on ${reply.from} takes your ${taken}.`
    if (reply.piece === 'k') return `${mine.san} is check, but the king gets out to ${reply.to}.`
    if (reply.captured) return `${mine.san} is check, but ${foe} answers ${reply.san}.`
    return `${mine.san} is check, but ${foe}’s ${replier} blocks it on ${reply.to}.`
  }

  if (chess.isCheckmate()) return `${foe} answers ${reply.san}, and that’s checkmate.`
  const cost: Cost = { fen, after: chess, line, best, score, foe, answer: missed(fen, answer), said: 0 }
  if (!reply.captured) return `${foe} answers ${reply.san}.${theRest(cost)}`

  const head = `${foe} answers ${reply.san} and takes your ${taken}.`
  const takers = takersOf(chess, reply.to)
  const back = gainOn(chess, reply.to)
  cost.said = PIECE_VALUES[reply.captured] - back - (mine.captured ? PIECE_VALUES[mine.captured] : 0)
  cost.even = !!mine.captured && cost.said === 0
  if (!takers.length) return `${head} Nothing of yours can take back.${theRest(cost)}`
  if (back === 0) {
    const mineBack = PIECE_NAMES[chess.get(takers[0])!.type]
    const again = retaker(chess, takers[0], reply.to)
    if (again)
      return `${head} If your ${mineBack} takes back, ${foe}’s ${again.name} on ${again.from} takes ${mineBack === 'queen' ? 'her' : 'it'}.${theRest(cost)}`
  }
  if (cost.said > 0) return `${head} You can take back, but you still end up ${points(cost.said)} behind on the trade.${theRest(cost)}`
  return `${head}${theRest(cost, true)}`
}

const last = (chess: Chess) => chess.history({ verbose: true }).pop()

type Cost = {
  fen: string
  /** The board after the opponent's reply. */
  after: Chess
  line: string[]
  best: number
  score: number
  foe: string
  /** Names the right move, when that's allowed. */
  answer: string
  /** Points the sentence has already said are lost. */
  said: number
  /** Both sides took something of the same worth. */
  even?: boolean
}

/**
 * The rest of the damage, when there's more than the sentence so far admits. The engine's numbers
 * never turn into points here: a lost bishop costs about 600 of them, not 300. So this names the
 * next piece that falls in the engine's own line, and only compares when no single piece does.
 */
function theRest({ fen, after, line, best, score, foe, answer, said, even }: Cost, traded = false): string {
  const tookOne = !traded && !!last(after)?.captured
  if (score <= -MATE) return said > 0 ? ` Worse, ${foe} can now force checkmate.` : ` Now ${foe} can force checkmate.`
  if (best >= MATE) return score < MATE ? ` You had a forced checkmate, and now it’s gone.${answer}` : answer
  const next = nextLoss(fen, after, line, said)
  if (next) return ` Even after your best answer, your ${next} goes${tookOne ? ' too' : ''}.`
  const gap = best - score
  if (score > -150) return said > 0 ? answer : answer || ` ${traded ? 'You can take back' : even ? 'That comes out even' : 'Nothing is lost'}, but you had something much better.`
  const like = gap < SIZES.pawns ? null : gap < SIZES.piece ? 'a knight' : 'a rook or more'
  if (said >= (like === 'a knight' ? 2 : 4) || !like) return said > 0 ? '' : answer || ' That leaves you clearly worse off than your best move.'
  return said > 0 ? ` That’s only the start: in all, it costs about as much as losing ${like}.` : ` That costs about as much as losing ${like}.${answer}`
}

/** Engine numbers that go with real losses, measured over the wrong moves of the first lessons. */
const SIZES = { pawns: 480, piece: 780 }

/** The next piece the opponent wins in the engine's line and gets to keep: "rook on h8", or just "rook" if it moved first. */
function nextLoss(fen: string, after: Chess, line: string[], said: number): string | null {
  const chess = new Chess(after.fen())
  const me = turnOf(fen)
  const before = balance(fen, me)
  for (let i = 1; i < line.length; i++) {
    const m = tryMove(chess, line[i])
    if (!m || chess.isCheckmate()) return null
    if (i % 2 || !m.captured || gainOn(chess, m.to) > 0) continue
    const lost = before - balance(chess.fen(), me)
    if (lost < Math.max(0, said) + Math.min(2, PIECE_VALUES[m.captured])) continue
    // A piece that only gets there later isn't on the board I'm looking at, so its square would confuse.
    const there = after.get(m.to)
    return PIECE_NAMES[m.captured] + (there?.type === m.captured && there.color === me ? ` on ${m.to}` : '')
  }
  return null
}

/** What the right move would have done, when it's a capture. */
function missed(fen: string, answer?: string): string {
  if (!answer) return ''
  const chess = new Chess(fen)
  const m = tryMove(chess, answer)
  if (!m) return ''
  if (!m.captured) return ` The move was ${m.san}.`
  const free = takersOf(chess, m.to).length === 0
  return ` You missed ${m.san}, which wins a ${PIECE_NAMES[m.captured]}${free ? ' for nothing' : ''}.`
}

/** The piece that would take after I take back. */
function retaker(chess: Chess, from: Square, on: Square): { name: string; from: Square } | null {
  if (!tryMove(chess, from + on) && !tryMove(chess, `${from}${on}q`)) return null
  const next = takersOf(chess, on)[0]
  const found = next ? { name: PIECE_NAMES[chess.get(next)!.type], from: next } : null
  chess.undo()
  return found
}

/** What solving a puzzle won, from the moves that were played. */
export function explainSolved(start: string, moves: string[]): string {
  const me = turnOf(start)
  const chess = new Chess(start)
  const first = tryMove(new Chess(start), moves[0])
  let last: Move | null = null
  for (const m of moves) last = tryMove(chess, m) ?? last
  if (chess.isCheckmate()) return moves.length === 1 ? `${last!.san}. The king has no way out: checkmate.` : `Checkmate, ending with ${last!.san}.`
  if (first?.captured) {
    const target = new Chess(start)
    if (target.attackers(first.to, other(me)).length === 0)
      return `Nothing defended the ${PIECE_NAMES[first.captured]} on ${first.to}, so ${first.san} wins it.`
  }
  const back = last?.captured || last?.promotion ? gainOn(chess, last.to) : 0
  const net = balance(chess.fen(), me) - balance(start, me) - back
  if (net > 0) return `Those moves put you ${points(net)} ahead of where you started.`
  return `${first?.san ?? 'That'} was the one move that works here.`
}

/** The moves of a line in normal notation. */
export function sayLine(fen: string, moves: string[]): string[] {
  const chess = new Chess(fen)
  const out: string[] = []
  for (const m of moves) {
    const move = tryMove(chess, m)
    if (!move) break
    out.push(move.san)
  }
  return out
}

export const uciOf = (fen: string, san: string) => toUci(new Chess(fen).move(san))
