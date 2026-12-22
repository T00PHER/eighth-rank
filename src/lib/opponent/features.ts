/**
 * What a player sees in a move: the inputs of the opponent's move-choice model.
 *
 * The same code runs in three places: when the model is fitted to real games, when it's tested,
 * and in the app. So a weight always means exactly what it meant when it was measured.
 *
 * Every feature describes one legal move in one position. Nothing here decides anything.
 */
import { Chess, PIECE_VALUES, toUci, type Color, type Move, type PieceSymbol } from '../chess'
import { attackersOf, attacks, cell, cheapest, KING, loose, moved, read, sign, wins, worth } from './board'

export type SurveyLine = {
  move: string
  /** Centipawns for the side to move after a one-move look and after the full look. */
  glance: number
  deep: number
}

/** A mate, on the centipawn scale the engine wrapper uses. */
const MATE = 29000

/** Lichess's own curve from centipawns to winning chances, 0 to 1. https://lichess.org/page/accuracy */
export const chances = (cp: number) => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))))

const file = (s: string) => s.charCodeAt(0) - 97
const row = (s: string, c: Color) => (c === 'w' ? Number(s[1]) - 1 : 8 - Number(s[1]))
const apart = (a: string, b: string) => Math.max(Math.abs(file(a) - file(b)), Math.abs(Number(a[1]) - Number(b[1])))
const CENTER = new Set(['d4', 'e4', 'd5', 'e5'])

export const FEATURES = [
  // How good the move really is.
  'lossDeep',
  'lossDeepCap',
  'lossGlance',
  'lossGlanceCap',
  'best',
  'allowsMate1',
  'missesMate',
  // Mate and checks.
  'mates',
  'check',
  'checkSafe',
  // Captures.
  'capture',
  'captureGain',
  'captureFree',
  'captureEven',
  'captureLoses',
  'recapture',
  'takesQueen',
  // What it leaves for the other side.
  'movedHangs',
  'movedHangsFar',
  'othersHang',
  'othersHangNew',
  'ignoresAttack',
  'saves',
  // Making threats.
  'attacksBigger',
  'attacksLoose',
  // Habits.
  'castles',
  'develops',
  'developsEarly',
  'sameAgain',
  'takesBackMove',
  'goesBack',
  'kingEarly',
  'queenEarly',
  'rookEarly',
  'centerPawn',
  'edgePawn',
  'twoSteps',
  'far',
  'nearLast',
  'towardKing',
  'promotes',
  'underpromotes',
  'passerPush',
  // Which piece people like to move, in the opening, the middle and the ending.
  'pawn0', 'knight0', 'bishop0', 'rook0', 'queen0', 'king0',
  'pawn1', 'knight1', 'bishop1', 'rook1', 'queen1', 'king1',
  'pawn2', 'knight2', 'bishop2', 'rook2', 'queen2', 'king2',
] as const

export type Feature = (typeof FEATURES)[number]
export const COUNT = FEATURES.length
const AT = Object.fromEntries(FEATURES.map((f, i) => [f, i])) as Record<Feature, number>
const KINDS: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/** Opening, middle or ending, by the big pieces left on the board (62 points at the start). */
export function phaseOf(cells: Int8Array, ply: number): 0 | 1 | 2 {
  let big = 0
  for (const p of cells) if (Math.abs(p) > 1) big += worth(p)
  if (big <= 26) return 2
  return ply < 20 && big >= 52 ? 0 : 1
}

export type Look = {
  uci: string
  x: Float32Array
  /** The kind of piece and the square it lands on, seen from its own side: a weight for each. */
  spot: number
}

/** 6 kinds of piece on 64 squares. Endings have none of their own. */
export const SPOTS = 384

/**
 * One row of numbers for every legal move. `history` is the end of the game so far, newest move
 * last. `survey` holds the engine's view of every legal move.
 */
export function look(fen: string, history: Move[], survey: SurveyLine[], ply: number): Look[] {
  const chess = new Chess(fen)
  const side = chess.turn()
  const me = sign(side)
  const foe = -me
  const cells = read(fen)
  const phase = phaseOf(cells, ply)
  const last = history[history.length - 1]
  const mine = history[history.length - 2]
  const lastTo = last ? cell(last.to) : -1
  const seen = new Map(survey.map((l) => [l.move, l]))
  const bestDeep = Math.max(...survey.map((l) => l.deep))
  const bestGlance = Math.max(...survey.map((l) => l.glance))
  // What already hangs before I move: the pieces I should be worried about.
  const worried = loose(cells, me)
  const king = nameOfKing(cells, foe)
  const canMate = bestDeep >= MATE

  return chess.moves({ verbose: true }).map((m) => {
    const uci = toUci(m)
    const x = new Float32Array(COUNT)
    const set = (f: Feature, v: number | boolean = 1) => {
      x[AT[f]] = Number(v)
    }
    const line = seen.get(uci)
    const deep = line?.deep ?? bestDeep - 600
    const glance = line?.glance ?? bestGlance - 600
    const lossDeep = chances(bestDeep) - chances(deep)
    const lossGlance = chances(bestGlance) - chances(glance)
    set('lossDeep', lossDeep)
    set('lossDeepCap', Math.min(lossDeep, 0.1))
    set('lossGlance', lossGlance)
    set('lossGlanceCap', Math.min(lossGlance, 0.1))
    set('best', deep === bestDeep)
    set('allowsMate1', deep <= -29999)
    set('missesMate', canMate && deep < MATE)

    const type = m.piece
    const value = PIECE_VALUES[type]
    const check = m.san.endsWith('+')
    const mates = m.san.endsWith('#')
    set('mates', mates)
    set('check', check)

    const from = cell(m.from)
    const to = cell(m.to)
    const after = moved(cells, uci)
    const own = wins(after, to, foe)
    const taken = m.captured ? PIECE_VALUES[m.captured] : 0
    if (m.captured) {
      const gain = taken - own
      set('capture')
      set('recapture', !!last?.captured && lastTo === to)
      set('takesQueen', m.captured === 'q')
      set('captureGain', Math.max(0, gain) / 3)
      set('captureFree', !attacks(after, to, foe))
      set('captureEven', gain === 0)
      set('captureLoses', gain < 0)
    }
    set('checkSafe', check && own === 0)

    // The moved piece stands where it can be won for more than it took.
    const hangs = Math.max(0, own - taken)
    set('movedHangs', mates ? 0 : hangs / 3)
    if (hangs > 0 && !mates) set('movedHangsFar', gap(cheapest(after, to, foe), to) >= 3)
    let others = 0
    let fresh = 0
    let ignored = 0
    for (const [sq, n] of mates ? [] : loose(after, me)) {
      if (sq === to) continue
      others = Math.max(others, n)
      if (!worried.has(sq)) fresh = Math.max(fresh, n)
      // A piece the last move attacked, still standing there.
      else if (attackersOf(after, sq, foe).includes(lastTo)) ignored = Math.max(ignored, n)
    }
    set('othersHang', others / 3)
    set('othersHangNew', fresh / 3)
    set('ignoresAttack', ignored / 3)
    set('saves', worried.has(from) && own === 0 ? Math.min(3, worried.get(from)! / 3) : 0)

    // Threats: what the moved piece attacks from its new square.
    if (own === 0) {
      let bigger = 0
      let easy = 0
      for (let i = 0; i < 64; i++) {
        const p = after[i] * foe
        if (p <= 1 || p === KING || !attackersOf(after, i, me).includes(to)) continue
        bigger = Math.max(bigger, worth(p) - value)
        if (!attacks(after, i, foe)) easy = Math.max(easy, worth(p))
      }
      set('attacksBigger', bigger / 3)
      set('attacksLoose', easy / 3)
    }

    const castles = m.isKingsideCastle() || m.isQueensideCastle()
    const home = row(m.from, side) === 0
    const minor = type === 'n' || type === 'b'
    set('castles', castles)
    set('develops', minor && home && phase < 2)
    set('developsEarly', minor && home && ply < 12)
    set('sameAgain', !!mine && mine.to === m.from && type !== 'p' && phase === 0)
    set('takesBackMove', !!mine && mine.to === m.from && mine.from === m.to && !m.captured)
    set('goesBack', type !== 'p' && type !== 'k' && row(m.to, side) < row(m.from, side))
    set('kingEarly', type === 'k' && !castles && phase < 2)
    set('queenEarly', type === 'q' && ply < 12)
    set('rookEarly', type === 'r' && ply < 16)
    set('centerPawn', type === 'p' && CENTER.has(m.to))
    set('edgePawn', type === 'p' && (file(m.from) === 0 || file(m.from) === 7) && phase < 2)
    set('twoSteps', type === 'p' && apart(m.from, m.to) === 2)
    set('far', type !== 'p' && !castles ? Math.max(0, apart(m.from, m.to) - 2) / 5 : 0)
    set('nearLast', last ? apart(m.to, last.to) <= 1 : 0)
    set('towardKing', king && !castles ? (apart(m.from, king) - apart(m.to, king)) / 4 : 0)
    set('promotes', m.promotion === 'q')
    set('underpromotes', !!m.promotion && m.promotion !== 'q')
    set('passerPush', type === 'p' && phase === 2 ? row(m.to, side) / 7 : 0)
    x[AT[(KINDS[type] + phase) as Feature]] = 1
    const kind = 'pnbrqk'.indexOf(type)
    const spot = phase === 2 ? -1 : kind * 64 + row(m.to, side) * 8 + file(m.to)
    return { uci, x, spot }
  })
}

const gap = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)))

function nameOfKing(cells: Int8Array, color: number): string | null {
  const at = cells.indexOf(KING * color)
  return at < 0 ? null : String.fromCharCode(97 + (at & 7)) + ((at >> 3) + 1)
}
