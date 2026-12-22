/**
 * npm run coach -- p2 [p2-count-3]
 *
 * Prints what the coach says after every wrong move, so a person can read it before it ships.
 * Lines marked * are written by hand, the rest are worked out from the reply table.
 */
import { Chess, playUci } from '../src/lib/chess'
import { explainWrong } from '../src/lib/explain'
import { bare } from './lib/facts'
import { readLesson, readReplies, tasksOf } from './lib/content'

const [id, only] = process.argv.slice(2)
const table = readReplies(id)
for (const t of tasksOf(await readLesson(id))) {
  if (only && !t.where.startsWith(only)) continue
  const row = table[t.fen]
  if (!row) continue
  console.log(`\n== ${t.where}  ${t.fen}\n   right: ${t.accept.map((u) => playUci(t.fen, u)?.move.san).join(' ')}`)
  for (const [uci, [score, line]] of Object.entries(row.moves).sort((a, b) => b[1][0] - a[1][0])) {
    const { san } = new Chess(t.fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    const own = t.wrong[bare(san)]
    const text = own ?? explainWrong({ fen: t.fen, uci, line: line.split(' ').filter(Boolean), best: row.best, score, mateTask: t.mate })
    console.log(`${own ? '*' : ' '} ${san.padEnd(7)} ${String(score - row.best).padStart(6)}  ${text}`)
  }
}
