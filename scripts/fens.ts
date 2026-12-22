/**
 * npm run fens [-- p2]
 *
 * Fills in `fen: ''` in a lesson from the `from` beside it, by playing the moves in chess.js.
 * Nobody types a position by hand.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { lessonFile, lessonIds } from './lib/content'
import { fenFrom } from './lib/source'

const wanted = process.argv.slice(2)
let bad = 0
for (const id of lessonIds().filter((x) => !wanted.length || wanted.includes(x))) {
  const file = lessonFile(id)
  let n = 0
  const text = readFileSync(file, 'utf8').replace(/fen: '',(\s*)from: '([^']+)'/g, (all, gap: string, from: string) => {
    try {
      n++
      return `fen: '${fenFrom(from)}',${gap}from: '${from}'`
    } catch (e) {
      bad++
      console.error(`${id}: ${(e as Error).message}\n   in "${from}"`)
      return all
    }
  })
  writeFileSync(file, text)
  console.log(`${id}: ${n} filled in`)
}
process.exit(bad ? 1 : 0)
