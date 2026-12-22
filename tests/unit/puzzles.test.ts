/** Choosing the next puzzle, with made-up files instead of the real ones. */
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { COLORS, PRACTICE, SKILLS } from '../../src/config'
import type { Attempt, DrillItem } from '../../src/lib/progress'
import { Puzzles, type PuzzleIndex, type Row } from '../../src/lib/puzzles'
import { seeded } from '../../src/lib/random'
import { FEN, placed } from './helpers'

/** 40 puzzles in every 100-point band of every skill. Every fourth one hangs a piece. */
function shelf() {
  const files: Record<string, Row[]> = {}
  const index: PuzzleIndex = { source: '2026-12-01', total: 0, files: {}, themes: { hangingPiece: {}, mateIn1: {} } }
  for (const { id } of SKILLS)
    for (let band = 400; band < 2400; band += 100) {
      const file = `${id}-${band}`
      files[file] = Array.from({ length: 40 }, (_, i): Row => {
        const theme = id === 'mate' ? 'mateIn1' : i % 4 === 0 ? 'hangingPiece' : 'fork'
        return [`${id}${band}x${i}`, FEN, 'd5c3 b2c3', band + Math.floor(i * 2.5), theme]
      })
      index.files[file] = 40
      index.themes[id === 'mate' ? 'mateIn1' : 'hangingPiece'][file] = id === 'mate' ? 40 : 10
    }
  const drills: DrillItem[] = Array.from({ length: 5 }, (_, i) => ({ type: 'drill', id: `attacks-${i}`, drill: 'attacks', fen: FEN, side: 'b', square: 'd5' }))
  const opened: string[] = []
  const store = new Puzzles(async (path) => {
    opened.push(path)
    if (path === 'puzzles/index.json') return index
    if (path === 'drills/attacks.json') return drills
    return files[path.slice(8, -5)]
  })
  return { store, opened }
}

const tried = (refs: string[]): Attempt[] =>
  refs.map((ref) => ({ ref, kind: 'drill', at: '2026-12-21T09:00:00.000Z', day: '2026-12-21', right: true, where: 'practice:p1' }))

describe('choosing a puzzle', () => {
  test('it’s close to the rating asked for, on the theme, and opens only a few files', async () => {
    const { store, opened } = shelf()
    for (const target of [450, 812, 1377, 2290]) {
      opened.length = 0
      const p = await store.nearest({ themes: ['hangingPiece'], skill: 'safety', target: () => target, tried: new Set(), spread: 5, rng: seeded(target) })
      expect(Math.abs(p.rating - target)).toBeLessThanOrEqual(30)
      expect(p.themes).toContain('hangingPiece')
      expect(p.skill).toBe('safety')
      expect(opened.length).toBeLessThanOrEqual(4)
    }
  })

  test('a puzzle never comes twice while there are others', async () => {
    const { store } = shelf()
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const p = await store.nearest({ themes: ['hangingPiece'], skill: 'safety', target: () => 800, tried: seen, spread: 8, rng: seeded(i) })
      expect(seen.has(p.id)).toBe(false)
      seen.add(p.id)
    }
    // All 200 of this skill are used up, so now one may come back.
    expect(seen.size).toBe(200)
    const again = await store.nearest({ themes: ['hangingPiece'], skill: 'safety', target: () => 800, tried: seen, spread: 8, rng: seeded(1) })
    expect(seen.has(again.id)).toBe(true)
  })

  test('practice puzzles sit about 200 below my rating in their skill', async () => {
    const { store } = shelf()
    const s = placed()
    s.p.ratings.skills.mate.r = 900
    for (let i = 0; i < 20; i++) {
      const item = await store.fetch(s, { type: 'puzzle', themes: ['mateIn1'] }, seeded(i))
      expect(item.type === 'puzzle' && Math.abs(item.rating - (900 - PRACTICE.belowRating))).toBeLessThanOrEqual(30)
    }
  })

  test('exam puzzles stay inside the exam’s range', async () => {
    const { store } = shelf()
    for (let i = 0; i < 40; i++) {
      const item = await store.fetch(placed(), { type: 'puzzle', themes: ['hangingPiece', 'fork'], skill: 'basic', range: { from: 950, to: 1050 } }, seeded(i))
      expect(item.type === 'puzzle' && item.rating >= 950 && item.rating <= 1050).toBe(true)
    }
  })

  test('a drill I haven’t tried comes before one I have', async () => {
    const { store } = shelf()
    const s = placed()
    s.attempts = tried(['attacks-0', 'attacks-1', 'attacks-2', 'attacks-3'])
    for (let i = 0; i < 10; i++) expect((await store.fetch(s, { type: 'drill', drill: 'attacks' }, seeded(i))).id).toBe('attacks-4')
  })

  test('a file that failed to load is asked for again', async () => {
    let broken = true
    const { store } = shelf()
    const flaky = new Puzzles(async (path) => {
      if (broken) throw new Error('offline')
      return (store as unknown as { load: (p: string) => Promise<unknown> }).load(path)
    })
    await expect(flaky.index()).rejects.toThrow('offline')
    broken = false
    expect((await flaky.index()).source).toBe('2026-12-01')
  })
})

test('the colors in the stylesheet are the ones in config.ts', () => {
  const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8')
  for (const [name, value] of Object.entries(COLORS)) {
    const token = '--' + name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
    expect(css.match(new RegExp(`${token}: (#[0-9a-f]{6})`, 'i'))?.[1].toUpperCase(), token).toBe(value.toUpperCase())
  }
})
