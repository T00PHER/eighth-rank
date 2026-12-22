/** What /next-lessons reads from an exported progress file. */
import { expect, test } from 'vitest'
import { inOrder, nextColumn, report } from '../../scripts/next'
import { CATALOG } from '../../src/content/catalog'
import { makeBackup, readBackup } from '../../src/lib/backup'
import type { Attempt } from '../../src/lib/progress'
import { at, placed } from './helpers'

test('the next column to write is the first one from my rank up that isn’t written', () => {
  // Pawn is written, so a Pawn's next column is Knight 1.
  expect(nextColumn('pawn')).toMatchObject({ rank: 'knight', column: 0 })
  expect(nextColumn('pawn')!.lessons.map((l) => l.id)).toEqual(CATALOG.knight.columns[0].map((l) => l.id))
  expect(nextColumn('bishop')).toMatchObject({ rank: 'bishop', column: 0 })
  // Rook has topics only: the names come first.
  expect(nextColumn('rook')).toMatchObject({ rank: 'rook', column: 0, lessons: [] })
  expect(nextColumn('rook')!.topics.length).toBeGreaterThan(0)
})

test('lessons on my weakest skill come first', () => {
  const order = inOrder(CATALOG.knight.columns[0], ['mate', 'hard', 'basic', 'safety', 'endgame']).map((l) => l.id)
  expect(order).toEqual(['n6', 'n7', 'n4', 'n5', 'n1', 'n2', 'n3'])
})

test('the report comes from the exported file alone', () => {
  const s = placed()
  s.p.ratings.skills.mate.r = 612
  s.attempts = Array.from({ length: 12 }, (_, i): Attempt => ({ at: at('2026-12-20').toISOString(), day: '2026-12-20', kind: 'puzzle', ref: `m${i}`, right: i < 4, where: 'practice:p5', theme: 'mateIn1', skill: 'mate', rating: 600 }))
  const text = report(readBackup(JSON.stringify(makeBackup(s, at('2026-12-21'))), at('2026-12-22')))
  const lines = text.split('\n')
  expect(lines[lines.indexOf('Skills, weakest first:') + 1]).toMatch(/Checkmate +612 +4 of 12 right lately/)
  expect(text).toContain('Mate in one: 4 of 12 right')
  expect(text).toContain('Write next: Knight, column 1 of 2.')
  // Checkmate is weakest, so its lessons lead the list.
  expect(lines[lines.indexOf('Write next: Knight, column 1 of 2.') + 1]).toMatch(/^ {2}n6 /)
})
