/** Where a position came from: a short legal game, or a Lichess puzzle. Never from memory. */
import { existsSync, readFileSync } from 'node:fs'
import { Chess, tryMove } from '../../src/lib/chess'

export type PuzzleRow = { id: string; fen: string; moves: string[]; rating: number; themes: string[] }

/** Rows of the Lichess file that lessons use, kept beside the lessons so they can be checked offline. */
export const SOURCES_FILE = new URL('../../src/content/sources/puzzles.csv', import.meta.url)

let rows: Map<string, PuzzleRow> | undefined

export function sourcePuzzles() {
  if (rows) return rows
  rows = new Map()
  if (!existsSync(SOURCES_FILE)) return rows
  for (const line of readFileSync(SOURCES_FILE, 'utf8').split('\n')) {
    const row = parseRow(line)
    if (row) rows.set(row.id, row)
  }
  return rows
}

/** PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags */
export function parseRow(line: string): PuzzleRow | null {
  const c = line.split(',')
  if (c.length < 8 || c[0] === 'PuzzleId' || line.startsWith('#')) return null
  return { id: c[0], fen: c[1], moves: c[2].split(' '), rating: Number(c[3]), themes: c[7].split(' ') }
}

/** Plays moves from the starting position. Throws on the first illegal one. */
export function fenAfter(moves: string, start?: string) {
  const chess = new Chess(start)
  for (const token of moves.replace(/\d+\.+/g, ' ').trim().split(/\s+/).filter(Boolean)) {
    try {
      chess.move(token)
    } catch {
      throw new Error(`"${token}" is illegal after ${chess.history().join(' ') || 'the start'}`)
    }
  }
  return chess.fen()
}

/**
 * "puzzle uviK0" is the board I'm shown: the position after the opponent's first move.
 * "puzzle uviK0 +2" plays two more moves of the solution. "puzzle uviK0 -" is the raw position.
 * "... then Kf8 Qh7" plays on from there with legal moves.
 */
export function fenFrom(source: string): string {
  const [base, then] = source.split(/\s+then\s+/)
  if (base.startsWith('fen ')) return then ? fenAfter(then, base.slice(4).trim()) : base.slice(4).trim()
  if (!base.startsWith('puzzle ')) return fenAfter(base)
  const [, id, step = '+0'] = base.split(/\s+/)
  const row = sourcePuzzles().get(id)
  if (!row) throw new Error(`Puzzle ${id} is not in src/content/sources/puzzles.csv`)
  const plies = step === '-' ? 0 : 1 + Number(step.replace('+', ''))
  const chess = new Chess(row.fen)
  for (const uci of row.moves.slice(0, plies)) if (!tryMove(chess, uci)) throw new Error(`${uci} is illegal in puzzle ${id}`)
  return then ? fenAfter(then, chess.fen()) : chess.fen()
}

const OPENINGS_FILE = new URL('../../src/content/sources/openings.txt', import.meta.url)
let games: Map<string, string[]> | undefined

/** The short legal games, by name, as lists of moves. */
export function openings() {
  if (games) return games
  games = new Map()
  for (const line of readFileSync(OPENINGS_FILE, 'utf8').split('\n')) {
    if (!line || line[0] === '#') continue
    const at = line.indexOf(':')
    games.set(line.slice(0, at), line.slice(at + 1).trim().split(/\s+/))
  }
  return games
}
