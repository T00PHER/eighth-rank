/** The puzzle and drill files the app ships, checked again with chess.js, and practice kept apart from the lessons. */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { boardKey, lessonBoards } from '../../scripts/lib/content'
import { PUZZLE_SET } from '../../src/config'
import { attackedSquares, Chess, playUci, type Square } from '../../src/lib/chess'
import { tradeValue } from '../../src/lib/explain'
import type { DrillItem } from '../../src/lib/progress'
import type { PuzzleIndex, Row } from '../../src/lib/puzzles'

const read = <T,>(path: string): T => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8')) as T
const drills = (kind: string) => read<DrillItem[]>(`drills/${kind}.json`)
const puzzleFiles = () => readdirSync(new URL('../../public/puzzles/', import.meta.url)).filter((f) => f !== 'index.json')
const answerOf = (d: DrillItem) => d.options!.find((o) => o.right)!
const kinds = ['attacks', 'loses', 'trade', 'opening', 'stalemate']

/** Collects what's wrong and looks at it once. A thousand separate checks are slow. */
const nothingWrong = <T,>(items: T[], problem: (item: T) => string | false | null | undefined) =>
  expect(items.flatMap((x) => problem(x) || [])).toEqual([])

describe('the drills the app ships', () => {
  it('there are plenty of each kind, on legal boards, with one right answer', () => {
    for (const kind of kinds) {
      const all = drills(kind)
      expect(all.length, kind).toBeGreaterThanOrEqual(130)
      expect(new Set(all.map((d) => d.id)).size, `${kind}: ids`).toBe(all.length)
      expect(new Set(all.map((d) => boardKey(d.fen))).size, `${kind}: boards`).toBe(all.length)
      nothingWrong(all, (d) => {
        new Chess(d.fen)
        if (d.drill !== kind) return `${d.id} is a ${d.drill} drill`
        if (kind === 'attacks') return !d.square && `${d.id} has no square`
        if (d.options!.filter((o) => o.right).length !== 1) return `${d.id} needs one right answer`
        return new Set(d.options!.map((o) => o.text)).size !== d.options!.length && `${d.id} repeats an option`
      })
    }
  })

  it('“what does it attack” always has something to tap', () => {
    nothingWrong(drills('attacks'), (d) => attackedSquares(d.fen, d.square as Square).length < 2 && d.id)
  })

  it('the move that loses a piece really lets one be taken, and the others are legal', () => {
    nothingWrong(drills('loses'), (d) => {
      if (d.options!.some((o) => playUci(d.fen, o.move!)?.move.san !== o.text)) return `${d.id}: an option isn’t a legal move`
      const after = playUci(d.fen, answerOf(d).move!)!
      const reply = playUci(after.fen, d.answer![0])
      return (!reply?.move.captured || reply.move.captured === 'p') && `${d.id}: the reply takes no piece`
    })
  })

  it('trades add up the way the answer says', () => {
    nothingWrong(drills('trade'), (d) => {
      const value = tradeValue(d.fen, d.move!)
      const word = value > 0 ? 'Good' : value < 0 ? 'Bad' : 'Even'
      return !answerOf(d).text.startsWith(word) && `${d.id}: worth ${value}, called ${answerOf(d).text}`
    })
  })

  it('opening moves are legal and the right one is a developing move, a center pawn or castling', () => {
    nothingWrong(drills('opening'), (d) => {
      if (d.options!.some((o) => playUci(d.fen, o.move!)?.move.san !== o.text)) return `${d.id}: an option isn’t a legal move`
      const { move } = playUci(d.fen, answerOf(d).move!)!
      return !(move.isKingsideCastle() || move.isQueensideCastle() || 'nbp'.includes(move.piece)) && d.id
    })
  })

  it('stalemate, checkmate or a legal move: chess.js agrees', () => {
    nothingWrong(drills('stalemate'), (d) => {
      const chess = new Chess(d.fen)
      const word = chess.isStalemate() ? 'Yes, stalemate' : chess.isCheckmate() ? 'No, it’s checkmate' : 'No, there’s a legal move'
      return answerOf(d).text !== word && `${d.id}: ${word}`
    })
  })
})

describe('the puzzles the app ships', () => {
  const index = read<PuzzleIndex>('puzzles/index.json')

  it('match their index', () => {
    const found: Record<string, number> = {}
    const themes: PuzzleIndex['themes'] = {}
    for (const f of puzzleFiles()) {
      const rows = read<Row[]>(`puzzles/${f}`)
      const name = f.slice(0, -5)
      found[name] = rows.length
      for (const t of PUZZLE_SET.lessonThemes) {
        const n = rows.filter((r) => r[4].split(' ').includes(t)).length
        if (n) (themes[t] ??= {})[name] = n
      }
    }
    expect(found).toEqual(index.files)
    expect(themes).toEqual(index.themes)
  })

  it('no hanging-piece puzzle is really a mate, and there are enough of every theme around my level', () => {
    nothingWrong(
      puzzleFiles().flatMap((f) => read<Row[]>(`puzzles/${f}`)),
      ([id, , , , t]) => t.includes('hangingPiece') && /mate/i.test(t) && `${id}: ${t}`,
    )
    for (const theme of PUZZLE_SET.lessonThemes) {
      // Practice sits 200 below my rating, so these bands serve ratings from 600 to 1100. Ten sets of ten.
      const near = Object.entries(index.themes[theme]).filter(([f]) => Number(f.split('-')[1]) < 900)
      expect(near.reduce((sum, [, n]) => sum + n, 0), theme).toBeGreaterThanOrEqual(100)
    }
  })

  it('never show a board that a drill gives away', () => {
    const ids = new Set(puzzleFiles().flatMap((f) => read<Row[]>(`puzzles/${f}`).map((r) => r[0])))
    nothingWrong(kinds.flatMap(drills), (d) => ids.has(d.id.slice(d.drill.length + 1)) && d.id)
  })
})

describe('practice never repeats a lesson', () => {
  it('no puzzle or drill shows a board from a reading, a question or a guided position', async () => {
    const taught = await lessonBoards()
    expect(taught.size).toBeGreaterThan(100)
    const files = puzzleFiles()
    expect(files.length).toBeGreaterThan(90)
    nothingWrong(
      files.flatMap((f) => read<Row[]>(`puzzles/${f}`)),
      ([id, fen, moves]) => {
        const lesson = taught.get(boardKey(playUci(fen, moves.split(' ')[0])!.fen)) ?? taught.get(boardKey(fen))
        return lesson && `puzzle ${id} is in ${lesson}`
      },
    )
    nothingWrong(kinds.flatMap(drills), (d) => taught.has(boardKey(d.fen)) && `${d.id} is in ${taught.get(boardKey(d.fen))}`)
  })
})
