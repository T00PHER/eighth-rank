import { describe, expect, it } from 'vitest'
import { writtenLessons } from '../../src/content/catalog'
import { LESSON_PICTURES, PUZZLES_PICTURE, THEME_PICTURES } from '../../src/content/pictures'
import { ALL_THEMES } from '../../src/lib/gate'
import { lessonFile } from '../e2e/states'

const themes = ALL_THEMES.filter((t) => writtenLessons().some((l) => l.id === t.lesson))
const pictures = { ...LESSON_PICTURES, ...THEME_PICTURES, puzzles: PUZZLES_PICTURE }

describe('the pictures', () => {
  it('cover every written lesson and every theme on the Puzzles tab', () => {
    expect(Object.keys(LESSON_PICTURES).sort()).toEqual(writtenLessons().map((l) => l.id).sort())
    expect(Object.keys(THEME_PICTURES).sort()).toEqual(themes.map((t) => t.id).sort())
  })

  it('come from the reading of a lesson, square for square', async () => {
    for (const [name, { from, fen, side, arrows = [] }] of Object.entries(pictures)) {
      const block = (await lessonFile(from[0])).reading.find((b) => b.id === from[1])
      if (block?.kind !== 'board') throw new Error(`${name}: lesson ${from[0]} has no board called ${from[1]}`)
      expect({ name, fen, side, arrows }).toEqual({ name, fen: block.fen, side: block.side, arrows: block.arrows ?? [] })
    }
  })

  it('show a part of the board with pieces on it', () => {
    for (const [name, { fen, part }] of Object.entries(pictures)) {
      expect(part, name).toMatch(/^[a-h][1-8][a-h][1-8]$/)
      const [files, rows] = [
        [part![0], part![2]].sort(),
        [Number(part![1]), Number(part![3])].sort(),
      ]
      const pieces = fen
        .split(' ')[0]
        .split('/')
        .flatMap((row, r) => [...row.replace(/\d/g, (n) => ' '.repeat(Number(n)))].map((p, f) => ({ p, file: 'abcdefgh'[f], row: 8 - r })))
        .filter(({ p, file, row }) => p !== ' ' && file >= files[0] && file <= files[1] && row >= rows[0] && row <= rows[1])
      expect(pieces.length, name).toBeGreaterThan(1)
    }
  })
})
