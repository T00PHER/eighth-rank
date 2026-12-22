import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeBook } from '../../scripts/opponent/book'
import { readGame } from '../../scripts/opponent/games'
import { LEVELS, PRIOR } from '../../scripts/opponent/prior'
import { OPPONENT } from '../../src/config'
import { boardOf, Chess, toUci, type Move, type Square } from '../../src/lib/chess'
import { dice, leaveGame, levelAfter, levelNow, piecesAfter, playMove, resign, sideNext, startGame, tableOf } from '../../src/lib/game'
import { allowed, isOpen } from '../../src/lib/gate'
import { attackersOf, cell, codeOf, loose, moved, nameOf, read, wins, write } from '../../src/lib/opponent/board'
import { FEATURES, look, SPOTS, type Feature, type Look, type SurveyLine } from '../../src/lib/opponent/features'
import { blend, bookKey, chancesOf, fromBook, pick, weightsAt, type Book, type Model } from '../../src/lib/opponent/model'
import { Survey } from '../../src/lib/opponent/survey'
import { planToday } from '../../src/lib/today'
import { withGames } from '../e2e/states'
import { at, FEN, placed, rng } from './helpers'

const SQUARES = Array.from({ length: 64 }, (_, i) => nameOf(i) as Square)

/** Positions from random legal games: odd ones, with checks and loose kings. Built once, since chess.js is slow. */
const RANDOM = (() => {
  const dice = rng()
  const out: { fen: string; last: Move[]; ply: number }[] = []
  for (let g = 0; g < 7; g++) {
    const chess = new Chess()
    const history: Move[] = []
    for (let i = 0; i < 90 && !chess.isGameOver(); i++) {
      const all = chess.moves({ verbose: true })
      history.push(chess.move(all[Math.floor(dice() * all.length)]))
      if (i % 6 === 0 && !chess.isGameOver()) out.push({ fen: chess.fen(), last: history.slice(-2), ply: history.length })
    }
  }
  return out
})()

/** Castling both ways, en passant and promotions with and without a capture. */
const SPECIAL = [
  'r3k2r/pppq1ppp/8/8/8/8/PPPQ1PPP/R3K2R w KQkq - 0 1',
  'r3k2r/pppq1ppp/8/8/8/8/PPPQ1PPP/R3K2R b KQkq - 0 1',
  'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
  'rnbqkbnr/pppp1ppp/8/8/3Pp3/8/PPP1PPPP/RNBQKBNR b KQkq d3 0 3',
  '1n2k3/P6P/8/8/8/8/p6p/1N2K3 w - - 0 1',
  '1n2k3/P6P/8/8/8/8/p6p/1N2K3 b - - 0 1',
]

/** An engine that finds every move equal, unless told what a move costs. */
const survey = (fen: string, cost: Record<string, number> = {}): SurveyLine[] =>
  new Chess(fen).moves({ verbose: true }).map((m) => ({ move: toUci(m), glance: -(cost[m.san] ?? 0), deep: -(cost[m.san] ?? 0) }))

const has = (l: Look, f: Feature) => l.x[FEATURES.indexOf(f)]
const looksAt = (moves: string, cost: Record<string, number> = {}) => {
  const chess = new Chess()
  const history = moves.split(' ').map((m) => chess.move(m))
  const fen = chess.fen()
  const looks = look(fen, history.slice(-2), survey(fen, cost), history.length)
  const of = (san: string) => looks.find((l) => l.uci === toUci(new Chess(fen).move(san)))!
  return { fen, history, looks, of }
}

describe('the opponent’s quick board', () => {
  it('agrees with chess.js about who attacks every square', () => {
    // One comparison at the end: an `expect` for each of 20,000 squares takes ten seconds.
    const wrong: string[] = []
    for (const { fen } of RANDOM) {
      const chess = new Chess(fen)
      const cells = read(fen)
      for (const sq of SQUARES)
        for (const color of ['w', 'b'] as const) {
          const mine = attackersOf(cells, cell(sq), color === 'w' ? 1 : -1).map(nameOf).sort().join()
          if (mine !== [...chess.attackers(sq, color)].sort().join()) wrong.push(`${fen} ${sq} ${color}: ${mine}`)
        }
    }
    expect(wrong).toEqual([])
  })
  it('agrees with chess.js about the board after every legal move', () => {
    let special = 0
    const wrong: string[] = []
    for (const fen of [...SPECIAL, ...RANDOM.map((r) => r.fen)]) {
      const cells = read(fen)
      for (const m of new Chess(fen).moves({ verbose: true })) {
        if (m.isEnPassant() || m.isKingsideCastle() || m.isQueensideCastle() || m.promotion) special++
        if (write(moved(cells, toUci(m))) !== boardOf(m.after)) wrong.push(`${fen} ${m.san}`)
      }
    }
    expect(wrong).toEqual([])
    expect(special).toBeGreaterThan(20)
  })
  it('works out what a chain of captures wins', () => {
    const cells = read(FEN)
    // Lesson 2: the knight on d5 is attacked twice and defended once.
    expect(wins(cells, cell('d5'), 1)).toBe(3)
    expect([...loose(cells, -1).keys()].map(nameOf)).toEqual(['d5'])
    // A rook doesn't win a defended pawn.
    expect(wins(read('4k3/4p3/3p4/8/8/8/3R4/4K3 w - - 0 1'), cell('d6'), 1)).toBe(0)
    // A king can't take a defended pawn, and can take a loose one.
    expect(wins(read('8/8/2p5/3p4/4K3/8/8/k7 w - - 0 1'), cell('d5'), 1)).toBe(0)
    expect(wins(read('8/8/8/3p4/4K3/8/8/k7 w - - 0 1'), cell('d5'), 1)).toBe(1)
    expect(codeOf('q')).toBe(5)
  })
})

describe('what the opponent sees in a move', () => {
  it('describes every legal move once', () => {
    for (const { fen, last, ply } of RANDOM.filter((_, i) => i % 3 === 0)) {
      const looks = look(fen, last, survey(fen), ply)
      expect(looks.map((l) => l.uci)).toEqual(new Chess(fen).moves({ verbose: true }).map(toUci))
      expect(looks.every((l) => l.x.every(Number.isFinite) && l.spot >= -1 && l.spot < SPOTS)).toBe(true)
    }
  })
  it('notices checkmate, free pieces, taking back and leaving a piece hanging', () => {
    const mate = looksAt('e4 e5 Bc4 Nc6 Qh5 Nf6')
    expect(has(mate.of('Qxf7#'), 'mates')).toBe(1)
    expect(mate.looks.filter((l) => has(l, 'mates'))).toHaveLength(1)
    // The queen on h5 is attacked by the knight on f6.
    expect(has(mate.of('a3'), 'ignoresAttack')).toBe(3)
    expect(has(mate.of('Qf3'), 'saves')).toBe(3)

    const free = looksAt('e4 e5 Nf3 Qg5')
    expect(has(free.of('Nxg5'), 'captureFree')).toBe(1)
    expect(has(free.of('Nxg5'), 'captureGain')).toBe(3)
    expect(has(free.of('Nxg5'), 'takesQueen')).toBe(1)

    const back = looksAt('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4')
    expect(has(back.of('Qxd4'), 'recapture')).toBe(1)
    expect(has(back.of('c3'), 'recapture')).toBe(0)

    const open = looksAt('e4 e5')
    // Ba6 can be taken by the pawn on b7 or the knight on b8: three points for nothing.
    expect(has(open.of('Ba6'), 'movedHangs')).toBe(1)
    expect(has(open.of('Bc4'), 'movedHangs')).toBe(0)
    expect(has(open.of('Bc4'), 'develops')).toBe(1)
  })
  it('knows castling, promotion and the end of a book opening', () => {
    const castle = looksAt('e4 e5 Nf3 Nc6 Bc4 Bc5')
    expect(has(castle.of('O-O'), 'castles')).toBe(1)
    expect(has(castle.of('Kf1'), 'kingEarly')).toBe(1)
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 60'
    const looks = look(fen, [], survey(fen), 118)
    expect(has(looks.find((l) => l.uci === 'a7a8q')!, 'promotes')).toBe(1)
    expect(has(looks.find((l) => l.uci === 'a7a8n')!, 'underpromotes')).toBe(1)
    // Endings have no favorite squares.
    expect(looks.every((l) => l.spot === -1)).toBe(true)
  })
})

const model: Model = { levels: LEVELS, features: [...FEATURES], weights: PRIOR, spots: new Array(SPOTS).fill(0), source: 'test' }

describe('how the opponent picks', () => {
  it('blends the two levels around a rating', () => {
    expect(blend(LEVELS, 700)).toEqual([[0, 1]])
    expect(blend(LEVELS, 2400)).toEqual([[LEVELS.length - 1, 1]])
    expect(blend(LEVELS, 1050)).toEqual([[1, 0.75], [2, 0.25]])
    expect(blend(LEVELS, 1200)).toEqual([[2, 1], [3, 0]])
  })
  it('gives every move a chance, and the chances add up to one', () => {
    const { looks } = looksAt('e4 e5 Bc4 Nc6 Qh5 Nf6')
    const p = chancesOf(looks, weightsAt(model, 1000), model.spots)
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    expect(Math.min(...p)).toBeGreaterThan(0)
    // Mate on the board is the likeliest move even at the lowest level.
    expect(looks[p.indexOf(Math.max(...p))].uci).toBe('h5f7')
  })
  it('hangs a piece less often the higher the level', () => {
    const cost = { Ba6: 550, Qh5: 250, Qg4: 300, Nh3: 60 }
    const { looks, of } = looksAt('e4 e5', cost)
    const at = (level: number) => chancesOf(looks, weightsAt(model, level), model.spots)[looks.indexOf(of('Ba6'))]
    expect(at(800)).toBeGreaterThan(at(1400))
    expect(at(1400)).toBeGreaterThan(at(2000))
  })
  it('plays the same move for the same dice', () => {
    const { fen, history } = looksAt('e4 e5 Nf3')
    const game = { id: 'g1', moves: ['e2e4', 'e7e5', 'g1f3'] }
    const once = () => pick(model, fen, history.slice(-2), survey(fen), 1000, dice(game), 3)
    expect(once()).toBe(once())
    const many = new Set(Array.from({ length: 40 }, (_, i) => pick(model, fen, history.slice(-2), survey(fen), 1000, dice({ ...game, id: `g${i}` }), 3)))
    expect(many.size).toBeGreaterThan(4)
  })
  it('reads the first and the last score of every move from the engine', () => {
    const s = new Survey()
    s.hear('info depth 1 seldepth 2 multipv 1 score cp 40 nodes 30 nps 1 hashfull 0 time 1 pv e2e4')
    s.hear('info depth 1 seldepth 2 multipv 2 score cp 10 nodes 30 nps 1 hashfull 0 time 1 pv d2d4 d7d5')
    s.hear('info depth 5 seldepth 7 multipv 1 score cp -12 lowerbound nodes 30 nps 1 hashfull 0 time 1 pv d2d4')
    s.hear('info depth 6 seldepth 7 multipv 1 score mate -2 nodes 30 nps 1 hashfull 0 time 1 pv e2e4 e7e5')
    s.hear('info depth 6 seldepth 7 multipv 2 score cp 25 nodes 30 nps 1 hashfull 0 time 1 pv d2d4')
    expect(s.result()).toEqual([
      { move: 'e2e4', glance: 40, deep: -29998 },
      { move: 'd2d4', glance: 10, deep: 25 },
    ])
  })
})

describe('the opening book', () => {
  const game = (moves: string, r: number) => ({ w: r, b: r, moves: moves.split(' '), clocks: [] })
  it('counts moves by level and forgets rare ones', () => {
    const games = [
      ...Array.from({ length: 60 }, () => game('e4 e5 Nf3 Nc6', 800)),
      ...Array.from({ length: 30 }, () => game('d4 d5 c4 e6', 2000)),
      game('h4 e5 Nf3 Nc6', 800),
    ]
    const book = makeBook(games)
    const start = book.positions[bookKey(new Chess().fen())]
    expect(start).toEqual({ e2e4: [60, 0, 0, 0, 0, 0, 0], d2d4: [0, 0, 0, 0, 0, 0, 30] })
    expect(fromBook(book, new Chess().fen(), 800, rng())).toBe('e2e4')
    expect(fromBook(book, new Chess().fen(), 2100, rng())).toBe('d2d4')
    // Halfway there's nothing between the two, and that's fine: the model takes over.
    expect(fromBook(book, new Chess().fen(), 1400, rng())).toBeNull()
    // Two lines that reach one position by different orders share an entry.
    const same = makeBook([...Array.from({ length: 30 }, () => game('e4 e5 Nf3 Nc6 Bc4', 800)), ...Array.from({ length: 30 }, () => game('Nf3 Nc6 e4 e5 Bc4', 800))])
    const c = new Chess()
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6']) c.move(m)
    expect(same.positions[bookKey(c.fen())]).toEqual({ f1c4: [60, 0, 0, 0, 0, 0, 0] })
  })
  it('reads a Lichess game and leaves out the ones that say little', () => {
    const head = (over: Record<string, string> = {}) =>
      new Map(Object.entries({ Event: 'Rated Rapid game', WhiteElo: '1010', BlackElo: '1050', TimeControl: '600+0', Termination: 'Normal', ...over }))
    const text = Array.from({ length: 6 }, (_, i) => `${i + 1}. ${['e4', 'Nf3?!', 'Bc4', 'O-O', 'd3', 'c3'][i]} { [%clk 0:0${9 - i}:58] } ${i + 1}... ${['e5', 'Nc6', 'Bc5', 'Nf6', 'd6', 'O-O'][i]} { [%eval 0.2] [%clk 0:09:0${i}] }`).join(' ') + ' 1-0'
    const g = readGame(head(), text)!
    expect(g.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'd6', 'c3', 'O-O'])
    expect(g.clocks.slice(0, 3)).toEqual([598, 540, 538])
    expect(readGame(head({ Event: 'Rated Blitz game' }), text)).toBeNull()
    expect(readGame(head({ Event: 'Casual Rapid game' }), text)).toBeNull()
    expect(readGame(head({ WhiteTitle: 'BOT' }), text)).toBeNull()
    expect(readGame(head({ BlackElo: '1400' }), text)).toBeNull()
    expect(readGame(head({ Termination: 'Abandoned' }), text)).toBeNull()
    expect(readGame(head({ TimeControl: '480+3' }), text)).toBeNull()
  })
})

const shipped = (name: string) => JSON.parse(readFileSync(new URL(`../../public/opponent/${name}.json`, import.meta.url), 'utf8'))
describe('the files the app ships', () => {
  it('have a weight for every feature this code knows, in the same order', () => {
    expect(existsSync(new URL('../../public/opponent/model.json', import.meta.url))).toBe(true)
    const m = shipped('model') as Model
    expect(m.features).toEqual([...FEATURES])
    // Empty means the hand-set starting weights, which no real game has corrected.
    expect(m.source).toMatch(/moves from rated rapid games/)
    expect(m.levels).toEqual([...m.levels].sort((a, b) => a - b))
    expect(m.weights).toHaveLength(m.levels.length)
    for (const row of m.weights) {
      expect(row).toHaveLength(FEATURES.length)
      expect(row.every(Number.isFinite)).toBe(true)
    }
    expect(m.spots).toHaveLength(SPOTS)
    expect(m.spots.every(Number.isFinite)).toBe(true)
  })
  it('hold only legal opening moves', () => {
    const b = shipped('openings') as Book
    expect(Object.keys(b.positions).length).toBeGreaterThan(50)
    for (const [key, moves] of Object.entries(b.positions)) {
      const chess = new Chess(`${key} - 0 1`)
      // The key leaves out en passant, so those captures aren't in the list to compare with.
      const legal = new Set(chess.moves({ verbose: true }).map(toUci))
      for (const m of Object.keys(moves)) if (!legal.has(m)) expect(chess.get(m.slice(0, 2) as Square)?.type).toBe('p')
    }
  })
})

/** A game I can drive from the test: my moves and the opponent's, in order. */
function playing(moves: string, side: 'w' | 'b' = 'w') {
  const s = placed()
  s.p.chesscom = 500
  s.p.opponent.color = side
  startGame(s, at('2026-12-22'))
  const chess = new Chess()
  for (const san of moves.split(' ').filter(Boolean)) playMove(s, toUci(chess.move(san)), at('2026-12-22'))
  return s
}

describe('a game against the opponent', () => {
  it('starts near my own strength', () => {
    const s = placed()
    s.p.chesscom = null
    expect(levelNow(s.p)).toBe(OPPONENT.start)
    s.p.chesscom = 500
    expect(levelNow(s.p)).toBe(1054)
    s.p.chesscom = 100
    expect(levelNow(s.p)).toBe(754)
    s.p.chesscom = 2900
    expect(levelNow(s.p)).toBe(OPPONENT.max)
  })
  it('moves up when I win, down when I lose, and by less as games go by', () => {
    expect(levelAfter(1042, 0, 'win')).toBe(1132)
    expect(levelAfter(1042, 0, 'loss')).toBe(952)
    expect(levelAfter(1042, 0, 'draw')).toBe(1042)
    expect(levelAfter(1042, 50, 'win')).toBe(1067)
    expect(levelAfter(OPPONENT.min, 0, 'loss')).toBe(OPPONENT.min)
  })
  it('ends in checkmate, for me or against me', () => {
    const won = playing('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#')
    expect(won.p.game!.over).toEqual({ how: 'checkmate', result: 'win', before: 1054, after: 1144 })
    expect(won.p.games).toHaveLength(1)
    expect(won.p.opponent.level).toBe(1144)
    const lost = playing('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', 'b')
    expect(lost.p.game!.over).toMatchObject({ how: 'checkmate', result: 'loss', after: 964 })
    // Nothing moves on a finished board.
    playMove(won, 'e8f7', at('2026-12-22'))
    expect(won.p.game!.moves).toHaveLength(7)
  })
  it('ends in a draw by the rules', () => {
    const again = playing('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8')
    expect(again.p.game!.over).toMatchObject({ how: 'repetition', result: 'draw', after: 1054 })
    // The shortest known stalemate, ten moves each.
    const stale = playing('e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6')
    expect(stale.p.game!.over).toMatchObject({ how: 'stalemate', result: 'draw' })
    expect(tableOf({ side: 'w', moves: [] }).end).toBeNull()
  })
  it('draws the last position of a past game', () => {
    for (const g of withGames(placed()).p.games) {
      const { fen, end } = tableOf(g)
      expect(piecesAfter(g.moves)).toBe(boardOf(fen))
      // These games also stand in for real ones in the browser tests, so they have to end the way they say.
      expect(end?.how ?? 'resigned').toBe(g.how)
      if (end) expect(end.result).toBe(g.result)
    }
  })

  it('takes turns with the colors, or keeps the one I picked', () => {
    const s = playing('')
    s.p.opponent.color = 'turns'
    resign(s, at('2026-12-22'))
    expect(s.p.game!.over).toMatchObject({ how: 'resigned', result: 'loss' })
    expect(sideNext(s.p)).toBe('b')
    leaveGame(s)
    expect(s.p.game).toBeNull()
    startGame(s, at('2026-12-23'))
    expect(s.p.game!.side).toBe('b')
    // A game that's still on isn't thrown away by starting another.
    const { id } = s.p.game!
    startGame(s, at('2026-12-24'))
    leaveGame(s)
    expect(s.p.game!.id).toBe(id)
  })
  it('ticks the day’s game and leaves the streak to the lessons', () => {
    const s = placed('2026-12-22')
    s.p.today = planToday(s, at('2026-12-22'))
    startGame(s, at('2026-12-22'))
    resign(s, at('2026-12-22'))
    expect(s.p.today.done).toEqual(['game'])
    expect(s.p.streak.count).toBe(0)
  })
  it('opens only after the placement test, and the board only with a game on it', () => {
    const s = placed()
    expect(isOpen(s, { to: 'play' })).toBe(true)
    expect(allowed(s, { to: 'game' })).toEqual({ to: 'play' })
    startGame(s, at('2026-12-22'))
    expect(allowed(s, { to: 'game' })).toEqual({ to: 'game' })
    s.p.placedAt = null
    expect(allowed(s, { to: 'game' })).toEqual({ to: 'home' })
    expect(allowed(s, { to: 'play' })).toEqual({ to: 'home' })
  })
})
