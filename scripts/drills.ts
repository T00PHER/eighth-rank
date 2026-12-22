/**
 * npm run drills [-- <kind>…] [--pool <file>]
 *
 * Builds public/drills: about 200 items for each kind of drill. The boards come from real Lichess
 * games (the pool that `npm run puzzles` sets aside, which the app never shows as puzzles), and for
 * the opening drill from the games in src/content/sources/openings.txt.
 *
 * chess.js and Stockfish work out every answer. Where the two don't agree, the item is thrown away.
 * So is a board that a lesson shows, because the lesson has given its answer.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { attackedSquares, Chess, COLOR_NAMES, controls, nameAt, other, PIECE_NAMES, PIECE_VALUES, playUci, SQUARES, takersOf, toUci, tryMove, turnOf, type Move, type PieceSymbol, type Square } from '../src/lib/chess'
import { explainWrong, gainOn, tradeValue } from '../src/lib/explain'
import { look } from '../src/lib/opponent/features'
import { attacks as hits, BISHOP, KING, KNIGHT, moved, nameOf, PAWN, QUEEN, read, ROOK, type Cells } from '../src/lib/opponent/board'
import { chancesOf, weightsAt, type Model } from '../src/lib/opponent/model'
import type { DrillItem } from '../src/lib/progress'
import type { Row } from '../src/lib/puzzles'
import { oneOf, seeded, shuffle, type Rng } from '../src/lib/random'
import { boardKey, lessonBoards } from './lib/content'
import { withEngines, type Engine } from './lib/engine'
import { CACHE, hash } from './lib/lichess'
import { openings } from './lib/source'

const DEPTH = 14
const args = process.argv.slice(2)
const poolAt = args.indexOf('--pool')
const poolFile = poolAt >= 0 ? args.splice(poolAt, 2)[1] : join(CACHE, 'drill-pool.json')

type Found = { item: Omit<DrillItem, 'type' | 'id'>; /** What it counts as, for the quotas. */ group: string; /** Limits look-alikes within a group. */ look?: string }
type Maker = {
  kind: DrillItem['drill']
  /** How many of each group. */
  want: Record<string, number>
  /** No more than this share of a group may look alike. */
  alike?: number
  /** `open` holds the groups that still need boards. */
  make: (engine: Engine, seed: string, rng: Rng, open: string[]) => Promise<Found | null>
  seeds: () => string[]
}

let pool: Row[] | null = null
const rows = () => (pool ??= JSON.parse(readFileSync(poolFile, 'utf8')) as Row[])
const rowOf = new Map<string, Row>()
const rowSeeds = (keep: (r: Row) => boolean) => () =>
  rows()
    .filter(keep)
    .map((r) => (rowOf.set(r[0], r), r[0]))

const has = (r: Row, ...themes: string[]) => themes.some((t) => r[4].split(' ').includes(t))
const afterFirst = (r: Row) => playUci(r[1], r[2].split(' ')[0])!
const pieceCount = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length
const points = (n: number) => `${n} point${n === 1 ? '' : 's'}`

/** A piece that would leave its king in check if it left the board. */
function pinned(chess: Chess, sq: Square) {
  const piece = chess.get(sq)!
  const king = chess.findPiece({ type: 'k', color: piece.color })[0]
  const foe = other(piece.color)
  if (chess.isAttacked(king, foe)) return true
  chess.remove(sq)
  const bare = chess.isAttacked(king, foe)
  chess.put(piece, sq)
  return bare
}

// ── What does it attack? ─────────────────────────────────────────────────────────────────────────

const REACH: Partial<Record<PieceSymbol, [number, number]>> = { n: [3, 8], b: [3, 9], r: [3, 10], q: [6, 13], p: [2, 2] }

const attacks: Maker = {
  kind: 'attacks',
  want: { n: 55, b: 55, r: 50, q: 40, p: 20 },
  seeds: rowSeeds((r) => r[3] < 1600),
  async make(_, seed, rng) {
    const row = rowOf.get(seed)!
    const fen = rng() < 0.5 ? row[1] : afterFirst(row).fen
    const chess = new Chess(fen)
    if (chess.isCheck()) return null
    const type = oneOf(['n', 'b', 'r', 'q', 'p'] as PieceSymbol[], rng)
    const [low, high] = REACH[type]!
    const fits = shuffle(
      SQUARES.filter((s) => chess.get(s)?.type === type),
      rng,
    ).find((s) => {
      const n = attackedSquares(fen, s).length
      return n >= low && n <= high && !pinned(chess, s)
    })
    if (!fits) return null
    return { item: { drill: 'attacks', fen, side: chess.get(fits)!.color, square: fits }, group: type }
  },
}

// ── Which of these moves loses a piece? ──────────────────────────────────────────────────────────

const model = JSON.parse(readFileSync(new URL('../public/opponent/model.json', import.meta.url), 'utf8')) as Model

/** How likely people around 1100 are to play each move, so the safe choices look natural too. */
async function likely(engine: Engine, fen: string) {
  const looks = look(fen, [], await engine.survey(fen), 30)
  const chances = chancesOf(looks, weightsAt(model, 1100), model.spots)
  return new Map(looks.map((l, i) => [l.uci, chances[i]]))
}

/** Whether the side to move can win a point or more by starting to capture somewhere. */
const somethingHangs = (fen: string) => {
  const chess = new Chess(fen)
  return SQUARES.some((s) => gainOn(chess, s) > 0)
}

const loses: Maker = {
  kind: 'loses',
  want: { capture: 200 },
  alike: 0.3,
  seeds: rowSeeds((r) => r[3] < 1500 && !has(r, 'mateIn1', 'mateIn2', 'mateIn3', 'backRankMate')),
  async make(engine, seed, rng) {
    const [, fen, solution] = rowOf.get(seed)!
    const [bad, reply] = solution.split(' ')
    const chess = new Chess(fen)
    if (chess.isCheck()) return null
    // On the board: the answer to the real mistake takes a piece and keeps it.
    const mine = playUci(fen, bad)!
    const theirs = playUci(mine.fen, reply)!
    const taken = theirs.move.captured
    if (!taken || taken === 'p') return null
    const lost = PIECE_VALUES[taken] - gainOn(new Chess(theirs.fen), theirs.move.to) - (mine.move.captured ? PIECE_VALUES[mine.move.captured] : 0)
    if (lost < 2) return null
    // And the engine sees the same thing from a normal, playable position.
    const [{ cp: best }] = await engine.analyse(fen, { depth: 12 })
    const [slip] = await engine.analyse(fen, { depth: 12, searchmoves: [bad], keepHash: true })
    if (Math.abs(best) > 500 || best - slip.cp < 250 || slip.mate !== undefined || slip.pv[1] !== reply) return null
    const chance = await likely(engine, fen)
    const natural = [...chance.keys()]
      .filter((m) => m !== bad && !m[4])
      .sort((a, b) => chance.get(b)! - chance.get(a)!)
      .filter((m) => !somethingHangs(playUci(fen, m)!.fen))
      .slice(0, 8)
    if (natural.length < 3) return null
    const safe = (await engine.analyse(fen, { multipv: natural.length, depth: 12, searchmoves: natural }))
      .filter((l) => best - l.cp <= 70)
      .sort((a, b) => chance.get(b.move)! - chance.get(a.move)!)
    // Three natural safe moves, by different pieces where there are enough.
    const chosen: string[] = []
    for (const once of [true, false])
      for (const l of safe) {
        if (chosen.length === 3 || chosen.includes(l.move)) continue
        if (once && [bad, ...chosen].some((m) => m.slice(0, 2) === l.move.slice(0, 2))) continue
        chosen.push(l.move)
      }
    if (chosen.length < 3) return null
    const san = (m: string) => playUci(fen, m)!.move.san
    const line = explainWrong({ fen, uci: bad, line: slip.pv.slice(1), best, score: slip.cp })
    return {
      item: {
        drill: 'loses',
        fen,
        side: turnOf(fen),
        options: shuffle([bad, ...chosen], rng).map((m) => ({
          move: m,
          text: san(m),
          ...(m === bad ? { right: true } : { note: `${san(m)} is safe.` }),
        })),
        answer: [reply],
        note: `${san(bad)} is the one that loses a piece. ${line}`,
      },
      group: 'capture',
      look: taken,
    }
  },
}

// ── Good trade, bad trade or even? ───────────────────────────────────────────────────────────────

/** Every capture on one square, each side using its cheapest piece for as long as it pays. */
function swaps(fen: string, uci: string): Move[] {
  const chess = new Chess(fen)
  const out = [tryMove(chess, uci)!]
  while (gainOn(chess, out[0].to) > 0) {
    const from = takersOf(chess, out[0].to)[0]
    out.push(tryMove(chess, from + out[0].to) ?? tryMove(chess, `${from}${out[0].to}q`)!)
  }
  return out
}

/** The trade in words: what each capture takes and where the count ends. */
function tradeStory(moves: Move[], value: number) {
  const said = moves.map((m, i) => {
    const worth = PIECE_VALUES[m.captured!]
    const what = i % 2 ? `your ${PIECE_NAMES[m.captured!]}` : `${m.captured === 'p' || i ? 'a' : 'a'} ${PIECE_NAMES[m.captured!]}`
    return `${m.san} takes ${what}, worth ${worth}.`
  })
  const end = value > 0 ? `You come out ${points(value)} ahead.` : value < 0 ? `You end up ${points(-value)} behind.` : 'Same value both ways.'
  return [...said, end].join(' ')
}

const TRADES = [
  { id: 'good', text: 'Good: I gain points' },
  { id: 'bad', text: 'Bad: I lose points' },
  { id: 'even', text: 'Even: same value' },
]

const trade: Maker = {
  kind: 'trade',
  want: { good: 75, bad: 75, even: 75 },
  alike: 0.3,
  seeds: rowSeeds((r) => r[3] < 1600),
  async make(engine, seed, rng) {
    const row = rowOf.get(seed)!
    const first = afterFirst(row)
    const early = rng() < 0.4
    const fen = early ? row[1] : first.fen
    const chess = new Chess(fen)
    if (chess.isCheck()) return null
    const all = shuffle(chess.moves({ verbose: true }), rng)
      .filter((m) => m.captured && !m.promotion && !m.isEnPassant())
      // Taking back isn't a trade question: the other side has already taken.
      .filter((m) => early || !first.move.captured || m.to !== first.move.to)
      .map((m) => ({ m, uci: toUci(m), value: tradeValue(fen, toUci(m)) }))
    // One of each sort, the rarest first. A one-point difference is too fine to call.
    const good = all.find(({ value }) => value >= 2)
    const even = all.find(({ value }) => value === 0)
    const bad = all.find(({ value }) => value <= -2)
    for (const { m, uci, value } of [good, even, bad].filter((x) => !!x)) {
      const aim = value > 0 ? 'good' : value < 0 ? 'bad' : 'even'
      const moves = swaps(fen, uci)
      if (moves.length < 2 || moves.length > 3) continue
      const [top] = await engine.analyse(fen, { depth: DEPTH })
      const [here] = await engine.analyse(fen, { depth: DEPTH, searchmoves: [uci] })
      const loss = top.cp - here.cp
      if (Math.abs(top.cp) > 1200 || here.mate !== undefined || top.mate !== undefined) return null
      if (aim === 'bad' ? loss < 200 : loss > 60) continue
      // The other side really does take back.
      if (here.pv[1]?.slice(2, 4) !== m.to) continue
      return {
        item: {
          drill: 'trade',
          fen,
          side: turnOf(fen),
          move: uci,
          options: TRADES.map((t) => ({ text: t.text, ...(t.id === aim ? { right: true } : {}) })),
          note: tradeStory(moves, value),
        },
        group: aim,
        look: m.piece + m.captured,
      }
    }
    return null
  },
}

// ── Which move follows the opening rules? ────────────────────────────────────────────────────────

const HOME: Record<string, PieceSymbol> = { b1: 'n', g1: 'n', c1: 'b', f1: 'b', b8: 'n', g8: 'n', c8: 'b', f8: 'b' }
const CENTER = ['d4', 'e4', 'd5', 'e5']

const atHome = (chess: Chess, color: 'w' | 'b') =>
  Object.entries(HOME).filter(([sq, type]) => {
    const p = chess.get(sq as Square)
    return p?.type === type && p.color === color && sq[1] === (color === 'w' ? '1' : '8')
  }).length

const wayOut = (chess: Chess, color: 'w' | 'b') => chess.getCastlingRights(color)

/** Which opening rule a move follows, with the sentence for it. */
function follows(fen: string, m: Move): string | null {
  const after = new Chess(m.after)
  if (m.isKingsideCastle() || m.isQueensideCastle()) return `${m.san} gets your king to safety and brings a rook toward the center.`
  if (HOME[m.from] === m.piece && !m.captured) {
    const hits = controls(after, m.to).filter((s) => CENTER.includes(s))
    if ('ah'.includes(m.to[0]) || !hits.length) return null
    return `${m.san} brings out a new piece, and it attacks ${hits.length === 1 ? `the center square ${hits[0]}` : `the center squares ${hits.sort().join(' and ')}`}.`
  }
  if (m.piece === 'p' && CENTER.includes(m.to) && !m.captured && m.isBigPawn()) {
    const before = new Chess(fen)
    const bishop = (m.from[0] === 'd' ? 'c' : 'f') + (m.color === 'w' ? '1' : '8')
    const freed = before.get(bishop as Square)?.type === 'b' && controls(after, bishop as Square).length > controls(before, bishop as Square).length
    return `${m.san} puts a pawn in the center${freed ? ' and opens a line for your bishop' : ''}.`
  }
  return null
}

/** Which rule a move breaks, with the sentence for it. */
function breaks(fen: string, m: Move): { rule: string; note: string } | null {
  if (m.captured || m.san.includes('+')) return null
  const chess = new Chess(fen)
  const rights = wayOut(chess, m.color)
  const waiting = atHome(chess, m.color)
  const homeRow = m.color === 'w' ? '1' : '8'
  if (m.piece === 'k' && !m.isKingsideCastle() && !m.isQueensideCastle() && (rights.k || rights.q))
    return { rule: 'king', note: `${m.san} moves your king, so he can’t castle anymore.` }
  if (m.piece === 'q' && m.from === `d${homeRow}` && waiting > 0 && Math.abs(Number(m.to[1]) - Number(homeRow)) >= 2)
    return { rule: 'queen', note: `${m.san} brings your queen out too soon. Knights and bishops come first.` }
  if (m.piece === 'r' && ((m.from === `h${homeRow}` && rights.k) || (m.from === `a${homeRow}` && rights.q)))
    return { rule: 'rook', note: `${m.san} moves the rook before you castle, so you can’t castle on that side anymore.` }
  if (m.piece === 'p' && 'ah'.includes(m.from[0]) && waiting > 0)
    return { rule: 'edge', note: `${m.san} pushes a pawn at the edge. It brings out no piece and touches no center square.` }
  // One step with the g-pawn is fine: it makes a home for the bishop.
  if (m.piece === 'p' && (m.from[0] === 'f' || (m.from[0] === 'g' && m.isBigPawn())) && waiting > 0 && !chess.isAttacked(m.from, other(m.color)))
    return { rule: 'shelter', note: `${m.san} moves a pawn your king wants to hide behind, and brings out no piece.` }
  if ((m.piece === 'n' || m.piece === 'b') && !HOME[m.from] && waiting > 0 && !chess.isAttacked(m.from, other(m.color)))
    return { rule: 'again', note: `${m.san} moves the same ${PIECE_NAMES[m.piece]} again while ${waiting === 1 ? 'another piece waits' : 'other pieces wait'} at home.` }
  return null
}

const opening: Maker = {
  kind: 'opening',
  want: { castle: 40, piece: 95, pawn: 35 },
  seeds: () => [...openings().entries()].flatMap(([name, moves]) => Array.from({ length: 13 }, (_, i) => `${name}/${i + 3}`).filter((s) => Number(s.split('/')[1]) < moves.length)),
  async make(engine, seed, rng) {
    const [name, ply] = seed.split('/')
    const moves = openings().get(name)!
    const chess = new Chess()
    for (const san of moves.slice(0, Number(ply))) chess.move(san)
    if (chess.isCheck()) return null
    const fen = chess.fen()
    const real = chess.move(moves[Number(ply)])
    const why = follows(fen, real)
    if (!why || somethingHangs(real.after)) return null
    // Up to three moves for each rule that one could break here.
    const slips = new Map<string, { move: string; text: string; note: string }[]>()
    for (const m of shuffle(new Chess(fen).moves({ verbose: true }), rng)) {
      const slip = breaks(fen, m)
      if (!slip) continue
      const list = slips.get(slip.rule) ?? []
      if (list.length < 3) slips.set(slip.rule, [...list, { move: toUci(m), text: m.san, note: slip.note }])
    }
    if (slips.size < 3) return null
    const asked = [toUci(real), ...[...slips.values()].flat().map((s) => s.move)]
    const [top] = await engine.analyse(fen, { depth: 12 })
    const lines = await engine.analyse(fen, { multipv: asked.length, depth: 12, searchmoves: asked, keepHash: true })
    const cp = new Map(lines.map((l) => [l.move, l.cp]))
    const right = cp.get(toUci(real))!
    if (top.cp - right > 40) return null
    // Worse by the engine's count too, but not a plain blunder that gives the answer away.
    const wrong = [...slips.values()].flatMap((list) => list.find((s) => right - cp.get(s.move)! >= 45 && right - cp.get(s.move)! <= 350) ?? [])
    if (wrong.length < 3) return null
    const options = [...shuffle(wrong, rng).slice(0, 3), { move: toUci(real), text: real.san, right: true }]
    return {
      item: { drill: 'opening', fen, side: turnOf(fen), options: shuffle(options, rng), note: why },
      group: real.san.startsWith('O') ? 'castle' : real.piece === 'p' ? 'pawn' : 'piece',
    }
  },
}

// ── Is this stalemate? ───────────────────────────────────────────────────────────────────────────

const STALEMATE = [
  { id: 'stalemate', text: 'Yes, stalemate' },
  { id: 'checkmate', text: 'No, it’s checkmate' },
  { id: 'move', text: 'No, there’s a legal move' },
]

/** What the side to move can do, in the words of the drill. */
function verdict(chess: Chess): { group: string; answer: string; note: string } | null {
  const color = chess.turn()
  const who = COLOR_NAMES[color]
  const king = chess.findPiece({ type: 'k', color })[0]
  const moves = chess.moves({ verbose: true })
  const others = SQUARES.filter((s) => chess.get(s)?.color === color && s !== king)
  if (chess.isCheckmate()) {
    const by = chess.attackers(king, other(color))
    if (by.length !== 1) return null
    return {
      group: 'checkmate',
      answer: 'checkmate',
      note: `The ${nameAt(chess, by[0])} on ${by[0]} gives check, and ${who} has no way out of it. Stalemate would need no check.`,
    }
  }
  if (chess.isCheck()) return null
  if (chess.isStalemate()) {
    const rest = others.length === 0 ? '' : others.length === 1 ? `, and the ${nameAt(chess, others[0])} on ${others[0]} can’t move` : `, and nothing else can move`
    return {
      group: others.length ? 'stalemate with more' : 'stalemate',
      answer: 'stalemate',
      note: `${who}’s king isn’t in check, but every square next to it is covered or taken${rest}. No legal move: the game is a draw.`,
    }
  }
  const kings = moves.filter((m) => m.piece === 'k')
  if (kings.length === 0) {
    const m = moves[0]
    return {
      group: 'other piece',
      answer: 'move',
      note: `The king is stuck, but the ${PIECE_NAMES[m.piece]} on ${m.from} can still move: ${m.san}. So the game goes on.`,
    }
  }
  if (moves.length === 1) return { group: 'one square', answer: 'move', note: `${who} has exactly one legal move, ${kings[0].san}. That’s enough: the game goes on.` }
  return null
}

const STEPS = {
  king: [1, -1, 8, -8, 7, -7, 9, -9],
  knight: [6, -6, 10, -10, 15, -15, 17, -17],
  rook: [1, -1, 8, -8],
  bishop: [7, -7, 9, -9],
}
const near = (a: number, b: number) => Math.abs((a & 7) - (b & 7)) <= 2

/**
 * Moves in an ending, fast: no castling, no en passant, and a pawn always becomes a queen.
 * chess.js would take minutes over this search. It replays every line that gets used.
 */
function quickMoves(cells: Cells, color: number): string[] {
  const out: string[] = []
  const add = (from: number, to: number, promotes = false) => {
    const uci = nameOf(from) + nameOf(to) + (promotes ? 'q' : '')
    const next = moved(cells, uci)
    if (!hits(next, next.indexOf(KING * color), -color)) out.push(uci)
  }
  for (let from = 0; from < 64; from++) {
    if (cells[from] * color <= 0) continue
    const kind = Math.abs(cells[from])
    if (kind === PAWN) {
      const last = color > 0 ? 6 : 1
      const start = color > 0 ? 1 : 6
      const ahead = from + 8 * color
      const promotes = from >> 3 === last
      if (!cells[ahead]) {
        add(from, ahead, promotes)
        if (from >> 3 === start && !cells[ahead + 8 * color]) add(from, ahead + 8 * color)
      }
      for (const to of [ahead - 1, ahead + 1]) if (near(from, to) && cells[to] * color < 0) add(from, to, promotes)
      continue
    }
    const far = kind === ROOK || kind === BISHOP || kind === QUEEN
    const steps = kind === KNIGHT ? STEPS.knight : kind === ROOK ? STEPS.rook : kind === BISHOP ? STEPS.bishop : STEPS.king
    for (const step of steps)
      for (let at = from, to = from + step; to >= 0 && to < 64 && near(at, to) && cells[to] * color <= 0; at = to, to += step) {
        add(from, to)
        if (!far || cells[to]) break
      }
  }
  return out
}

/** The group a board belongs to, before chess.js confirms it. */
function quickGroup(cells: Cells, color: number, moves: string[]) {
  const king = cells.indexOf(KING * color)
  const checked = hits(cells, king, -color)
  if (!moves.length) return checked ? 'checkmate' : cells.some((p, i) => p * color > 0 && i !== king) ? 'stalemate with more' : 'stalemate'
  if (checked) return null
  const byKing = moves.filter((m) => m.startsWith(nameOf(king))).length
  return !byKing ? 'other piece' : moves.length === 1 ? 'one square' : null
}

const stalemate: Maker = {
  kind: 'stalemate',
  want: { stalemate: 45, 'stalemate with more': 25, checkmate: 35, 'one square': 40, 'other piece': 25 },
  alike: 0.4,
  seeds: rowSeeds((r) => has(r, 'endgame', 'pawnEndgame', 'queenEndgame', 'rookEndgame', 'queenRookEndgame', 'mateIn1', 'mateIn2') && pieceCount(r[1]) <= 8),
  async make(_, seed, rng, open) {
    const row = rowOf.get(seed)!
    // Legal moves from a real ending, up to four deep. Short walks first: they stay closest to the
    // real game. The rarest kind of board that's still needed wins, because the others fill up by
    // themselves.
    const found: Record<string, string[]> = {}
    let left = 0
    const visit = (cells: Cells, color: number, depth: number, path: string[]) => {
      if (left-- <= 0) return
      const moves = quickMoves(cells, color)
      const helpers = [...cells].filter((p) => p * color < 0 && Math.abs(p) !== KING).map(Math.abs)
      if (path.length && helpers.length <= 3 && helpers.some((k) => k === QUEEN || k === ROOK)) {
        const group = quickGroup(cells, color, moves)
        if (group && open.includes(group)) found[group] ??= path
      }
      if (path.length < depth) for (const m of shuffle(moves, rng)) visit(moved(cells, m), -color, depth, [...path, m])
    }
    for (const depth of [2, 3, 4]) {
      left = 4000
      visit(read(row[1]), turnOf(row[1]) === 'w' ? 1 : -1, depth, [])
      if (Object.keys(found).length >= Math.min(3, open.length)) break
    }
    const aim = ['stalemate', 'stalemate with more', 'checkmate', 'other piece', 'one square'].find((g) => found[g])
    if (!aim) return null
    const path = found[aim]
    const chess = new Chess(row[1])
    for (const m of path) if (!tryMove(chess, m)) throw new Error(`${m} isn’t legal in ${chess.fen()}`)
    const v = verdict(chess)
    if (v?.group !== aim) return null
    const strong = other(chess.turn())
    return {
      item: {
        drill: 'stalemate',
        fen: chess.fen(),
        side: strong,
        options: STALEMATE.map((o) => ({ text: o.text, ...(o.id === v.answer ? { right: true } : {}) })),
        note: v.note,
      },
      group: aim,
      look: SQUARES.map((q) => chess.get(q))
        .filter((p) => p && p.color === strong && p.type !== 'k')
        .map((p) => p!.type)
        .sort()
        .join(''),
    }
  },
}

// ── Building ─────────────────────────────────────────────────────────────────────────────────────

async function build(maker: Maker) {
  const { kind, want, alike = 1, make, seeds } = maker
  const started = Date.now()
  const queue = seeds().sort((a, b) => hash(kind + a) - hash(kind + b))
  const kept: DrillItem[] = []
  const count: Record<string, number> = {}
  const boards = new Set<string>()
  let tried = 0
  const missing = () => Object.keys(want).filter((g) => (count[g] ?? 0) < want[g])
  while (missing().length && queue.length) {
    const batch = queue.splice(0, 160)
    tried += batch.length
    // Kept in the order of the queue, so the same pool always gives the same drills.
    const open = missing()
    const found = await withEngines(batch, (engine, seed) => make(engine, seed, seeded(hash(seed + kind)), open))
    if (process.stdout.isTTY || tried % 480 === 0) console.log(`  ${kind}: ${kept.length} after ${tried - batch.length}`)
    found.forEach((f, i) => {
      if (!f || (count[f.group] ?? 0) >= (want[f.group] ?? 0)) return
      const key = `${f.group}/${f.look}`
      if (f.look && (count[key] ?? 0) >= Math.ceil(want[f.group] * alike)) return
      const board = boardKey(f.item.fen)
      if (boards.has(board) || taught.has(board)) return
      boards.add(board)
      count[f.group] = (count[f.group] ?? 0) + 1
      count[key] = (count[key] ?? 0) + 1
      kept.push({ type: 'drill', id: `${kind}-${batch[i].replace(/[^\w-]/g, '-')}`, ...f.item })
    })
  }
  const out = new URL('../public/drills/', import.meta.url)
  mkdirSync(out, { recursive: true })
  writeFileSync(new URL(`${kind}.json`, out), JSON.stringify(kept))
  const groups = Object.keys(want).map((g) => `${g} ${count[g] ?? 0}/${want[g]}`)
  console.log(`${kind}: ${kept.length} from ${tried} tries in ${Math.round((Date.now() - started) / 1000)}s (${groups.join(', ')})`)
}

const taught = await lessonBoards()
const makers = { attacks, loses, trade, opening, stalemate }
const chosen = (args.length ? args : Object.keys(makers)) as (keyof typeof makers)[]
for (const kind of chosen) await build(makers[kind])
