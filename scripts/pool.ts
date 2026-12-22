/**
 * npm run pool -- <kind> [file] [--acc 3] [--ply 14] [--grep c6]
 *
 * Lists positions from the finder, with what the last move changed: "left" means it stopped
 * defending the target, "opened" means it uncovered a line to it.
 */
import { readFileSync } from 'node:fs'
import { Chess, type Square } from '../src/lib/chess'
import type { Found } from './find'
import { fenAfter } from './lib/source'

const [kind, file = '.cache/pool.jsonl'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'))
const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(`--${name}`)
  return at > 0 ? process.argv[at + 1] : fallback
}
const rows: Found[] = readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
let n = 0
for (const r of rows) {
  const sans = r.from.split(' ')
  if (r.kind !== kind || r.accept.length > Number(arg('acc', '99')) || sans.length > Number(arg('ply', '99'))) continue
  if (arg('grep', '') && !JSON.stringify(r).includes(arg('grep', ''))) continue
  const before = new Chess(fenAfter(sans.slice(0, -1).join(' ')))
  const move = before.move(sans[sans.length - 1])
  before.undo()
  const now = new Chess(r.fen)
  const foe = now.turn() === 'w' ? 'b' : 'w'
  const notes = r.hanging.map((h) => {
    const at = (h.length > 2 ? h.slice(2, 4) : h) as Square
    const had = before.get(at) ? before.attackers(at, foe) : []
    const mine = now.attackers(at, now.turn())
    const was = before.get(at) ? before.attackers(at, now.turn()) : []
    const tags = [
      move.to === at && 'moved there',
      had.includes(move.from) && 'left',
      mine.some((s) => !was.includes(s) && s !== move.to) && move.to !== at && 'opened',
      `by ${mine.map((s) => now.get(s)!.type + s).join(',')}`,
      `def ${now.attackers(at, foe).map((s) => now.get(s)!.type + s).join(',') || '-'}`,
    ]
    return `${now.get(at)?.type ?? '-'}${at} (${tags.filter(Boolean).join('; ')})`
  })
  n++
  console.log(`${r.me} | ${r.from} | ${notes.join(' ')} | ok ${r.accept.length > 12 ? r.accept.length : r.accept.join(' ')} | gap ${r.gap} sc ${r.score} | ${r.best}`)
}
console.log(`${n} positions`)
