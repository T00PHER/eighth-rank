/** Games against the opponent: starting one, playing it, ending it, and the level that follows my results. */
import { OPPONENT } from '../config'
import type { Side } from '../content/types'
import { Chess, tryMove, type Move } from './chess'
import { dayOf } from './dates'
import { tick } from './finish'
import { moved, read, write } from './opponent/board'
import type { Game, GameEnd, GameOver, PastGame, Progress, State } from './progress'
import { seeded, type Rng } from './random'

const bound = (n: number) => Math.min(OPPONENT.max, Math.max(OPPONENT.min, Math.round(n)))

/** The opponent's level right now. Before the first game it's a guess from my chess.com rating. */
export function levelNow(p: Progress): number {
  if (p.opponent.level !== null) return p.opponent.level
  if (p.chesscom === null) return OPPONENT.start
  const { chesscom, lichess, slope } = OPPONENT.fromChesscom
  return bound(lichess + slope * (p.chesscom - chesscom))
}

/** The side I play next: the one I picked, or the other one from last time. */
export function sideNext(p: Progress): Side {
  if (p.opponent.color !== 'turns') return p.opponent.color
  return p.games[p.games.length - 1]?.side === 'w' ? 'b' : 'w'
}

export function startGame(s: State, now: Date) {
  const { p } = s
  if (p.game && !p.game.over) return
  const level = levelNow(p)
  p.opponent.level = level
  p.game = { id: `g${now.getTime().toString(36)}`, startedAt: now.toISOString(), side: sideNext(p), level, moves: [] }
}

export type Table = {
  fen: string
  /** Every move so far, with what it took and where from. */
  history: Move[]
  mine: boolean
  end: { how: GameEnd; result: GameOver['result'] } | null
}

/** The board after the moves so far, and whether the rules have ended the game. */
export function tableOf(game: Pick<Game, 'moves' | 'side'>): Table {
  const chess = new Chess()
  for (const m of game.moves) if (!tryMove(chess, m)) throw new Error(`${m} is illegal in this game`)
  const mine = chess.turn() === game.side
  const how: GameEnd | null = chess.isCheckmate()
    ? 'checkmate'
    : chess.isStalemate()
      ? 'stalemate'
      : chess.isInsufficientMaterial()
        ? 'material'
        : chess.isThreefoldRepetition()
          ? 'repetition'
          : chess.isDrawByFiftyMoves()
            ? 'fifty'
            : null
  // Whoever has to move in a checkmate has lost.
  const end = how && { how, result: how !== 'checkmate' ? ('draw' as const) : mine ? ('loss' as const) : ('win' as const) }
  return { fen: chess.fen(), history: chess.history({ verbose: true }), mine: mine && !end, end }
}

/** The pieces after these moves, for a small picture. Replaying a list of games in chess.js would stall a phone. */
export const piecesAfter = (moves: string[]) => write(moves.reduce(moved, read(new Chess().fen())))

/** The level after a result. Early games move it a lot, later ones a little. A draw changes nothing. */
export function levelAfter(level: number, played: number, result: GameOver['result']): number {
  const step = OPPONENT.steps[Math.min(played, OPPONENT.steps.length - 1)]
  return bound(level + (result === 'win' ? step : result === 'loss' ? -step : 0))
}

function finish(s: State, how: GameEnd, result: GameOver['result'], now: Date) {
  const { p } = s
  const game = p.game!
  const after = levelAfter(game.level, p.games.length, result)
  game.over = { how, result, before: game.level, after }
  const past: PastGame = { id: game.id, side: game.side, level: game.level, moves: game.moves, at: now.toISOString(), day: dayOf(now), how, result }
  p.games.push(past)
  p.opponent.level = after
  // It counts as the day's game. The streak belongs to the lessons.
  tick(s, 'game', now, { streak: false })
}

/** Adds one move, mine or the opponent's, and ends the game when the rules say so. */
export function playMove(s: State, uci: string, now: Date) {
  const { game } = s.p
  if (!game || game.over) return
  const next = { ...game, moves: [...game.moves, uci] }
  const { end } = tableOf(next)
  game.moves = next.moves
  if (end) finish(s, end.how, end.result, now)
}

export function resign(s: State, now: Date) {
  if (s.p.game && !s.p.game.over) finish(s, 'resigned', 'loss', now)
}

/** Clears a finished game off the board. */
export function leaveGame(s: State) {
  if (s.p.game?.over) s.p.game = null
}

/** The same dice for the same move of the same game, so closing the app can't change a reply. */
export function dice(game: Pick<Game, 'id' | 'moves'>): Rng {
  let h = 2166136261
  for (const ch of `${game.id}/${game.moves.length}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return seeded(h >>> 0)
}

export type Score = { won: number; lost: number; drawn: number }

export const scoreOf = (games: PastGame[]): Score => ({
  won: games.filter((g) => g.result === 'win').length,
  lost: games.filter((g) => g.result === 'loss').length,
  drawn: games.filter((g) => g.result === 'draw').length,
})

/** How a finished game ended, in a few words. */
export function endWords(how: GameEnd, moves: number): string {
  const n = Math.ceil(moves / 2)
  switch (how) {
    case 'checkmate':
      return `Checkmate on move ${n}`
    case 'resigned':
      return `Resigned on move ${Math.max(1, n)}`
    case 'stalemate':
      return `Stalemate on move ${n}`
    case 'repetition':
      return 'The same position came up three times'
    case 'fifty':
      return 'Fifty moves without a capture or a pawn move'
    case 'material':
      return 'Too little left to give checkmate'
  }
}
