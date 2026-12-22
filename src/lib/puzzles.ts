/**
 * Finds puzzles and drills in the small files that `npm run puzzles` and `npm run drills` make.
 * The app, the tests and the placement simulation all pick through this file.
 */
import { PRACTICE, PUZZLE_SET, type SkillId } from '../config'
import type { DrillItem, Item, PlayoutItem, PuzzleItem, State } from './progress'
import { randomEnding } from './playout'
import type { Rng } from './random'
import { triedIds, type Need } from './sets'

/** id, position before the opponent's move, moves, rating, themes */
export type Row = [id: string, fen: string, moves: string, rating: number, themes: string]

export type PuzzleIndex = {
  /** The date on the Lichess file. */
  source: string
  total: number
  /** How many puzzles each file holds, such as "safety-400". */
  files: Record<string, number>
  /** How many of each lesson theme each file holds. */
  themes: Record<string, Record<string, number>>
}

export type Loader = (path: string) => Promise<unknown>

/** The lowest rating in a file's band, and its skill. */
const parse = (file: string) => {
  const at = file.lastIndexOf('-')
  return { skill: file.slice(0, at) as SkillId, band: Number(file.slice(at + 1)) }
}

export class Puzzles {
  private files = new Map<string, Promise<unknown>>()
  constructor(private load: Loader) {}

  private get<T>(path: string): Promise<T> {
    let file = this.files.get(path)
    if (!file) {
      file = this.load(path)
      // A failed load isn't remembered, so trying again can work.
      file.catch(() => this.files.delete(path))
      this.files.set(path, file)
    }
    return file as Promise<T>
  }

  index = () => this.get<PuzzleIndex>('puzzles/index.json')
  private rows = (file: string) => this.get<Row[]>(`puzzles/${file}.json`)

  /**
   * The closest untried puzzle to a target rating. It opens the nearest files first and stops as
   * soon as it has enough to choose from, so it only ever reads a few.
   */
  async nearest(want: {
    themes?: string[]
    skill?: SkillId
    target: (skill: SkillId) => number
    range?: { from: number; to: number }
    tried: Set<string>
    /** Picks at random among this many of the closest. */
    spread: number
    rng: Rng
  }): Promise<PuzzleItem> {
    const { themes, skill, target, range, tried, spread, rng } = want
    const index = await this.index()
    const away = (file: string) => {
      const f = parse(file)
      return Math.abs(f.band + PUZZLE_SET.bandSize / 2 - target(f.skill))
    }
    const files = Object.keys(index.files)
      .filter((f) => !skill || parse(f).skill === skill)
      .filter((f) => !themes || skill || themes.some((t) => (index.themes[t] ? index.themes[t][f] > 0 : true)))
      .sort((a, b) => away(a) - away(b))
    for (const allowTried of [false, true]) {
      const found: { row: Row; skill: SkillId; off: number }[] = []
      for (const file of files) {
        const f = parse(file)
        const near = found.sort((a, b) => a.off - b.off).slice(0, spread)
        // Every puzzle in this file is further away than the ones already found.
        if (near.length === spread && near[spread - 1].off <= away(file) - PUZZLE_SET.bandSize / 2) break
        for (const row of await this.rows(file)) {
          if (!allowTried && tried.has(row[0])) continue
          const its = row[4].split(' ')
          if (themes && !themes.some((t) => its.includes(t))) continue
          if (range && (row[3] < range.from || row[3] > range.to) && !allowTried) continue
          found.push({ row, skill: f.skill, off: Math.abs(row[3] - target(f.skill)) })
        }
      }
      if (!found.length) continue
      const near = found.sort((a, b) => a.off - b.off).slice(0, spread)
      const { row, skill: filed } = near[Math.floor(rng() * near.length)]
      return toItem(row, filed, themes)
    }
    throw new Error(`No puzzle found for ${themes?.join(', ') ?? skill}`)
  }

  forPlacement(skill: SkillId, rating: number, tried: Set<string>, rng: Rng) {
    return this.nearest({ skill, target: () => rating, tried, spread: 5, rng })
  }

  async drill(kind: DrillItem['drill'], tried: Set<string>, rng: Rng): Promise<DrillItem> {
    const all = await this.get<DrillItem[]>(`drills/${kind}.json`)
    const fresh = all.filter((d) => !tried.has(d.id))
    const from = fresh.length ? fresh : all
    return from[Math.floor(rng() * from.length)]
  }

  /** Turns "what comes next" into a real item for the board. */
  async fetch(s: State, need: Need, rng: Rng = Math.random): Promise<Item> {
    if (need.type === 'item') return need.item
    const tried = triedIds(s)
    if (need.type === 'drill') {
      if (need.drill === 'playout') return playout(rng)
      return this.drill(need.drill, tried, rng)
    }
    const { range } = need
    return this.nearest({
      themes: need.themes,
      skill: need.skill,
      target: range
        ? () => range.from + rng() * (range.to - range.from)
        : (skill) => s.p.ratings.skills[skill].r - PRACTICE.belowRating,
      range,
      tried,
      spread: 8,
      rng,
    })
  }
}

function playout(rng: Rng): PlayoutItem {
  const pieces = rng() < 0.5 ? 'queen' : 'rooks'
  const { fen, side } = randomEnding(pieces, rng)
  return { type: 'playout', id: `playout-${fen.split(' ')[0]}`, fen, side, pieces }
}

export function toItem([id, fen, moves, rating, themes]: Row, skill: SkillId, wanted?: string[]): PuzzleItem {
  const all = themes.split(' ')
  return {
    type: 'puzzle',
    id,
    fen,
    moves: moves.split(' '),
    rating,
    skill,
    themes: all,
    theme: wanted?.find((t) => all.includes(t)) ?? all[0],
  }
}

/** In the app, files come from beside the page, and the service worker keeps them for offline use. */
export const puzzles = new Puzzles(async (path) => {
  const res = await fetch(new URL(path, document.baseURI))
  if (!res.ok) throw new Error(`Couldn’t load ${path}`)
  return res.json()
})

