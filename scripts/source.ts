/**
 * npm run source -- <theme> [--from 400] [--to 900] [--men 16] [--count 12] [--skip 0]
 * npm run source -- add <id> <id> ...
 *
 * Finds Lichess puzzles for a lesson. The first form draws the boards I'd be shown, simplest
 * first, with the solution and every check. The second copies the rows a lesson uses into
 * src/content/sources/puzzles.csv, so the checker can replay them without the big file.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { Chess, tryMove } from '../src/lib/chess'
import { download, linesOf, readRow, type LichessRow } from './lib/lichess'
import { parseRow, SOURCES_FILE } from './lib/source'

const [what, ...rest] = process.argv.slice(2)
const arg = (name: string, fallback: number) => {
  const at = rest.indexOf(`--${name}`)
  return at >= 0 ? Number(rest[at + 1]) : fallback
}
const men = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length

/** The board I'd see, as eight rows of text. */
function draw(fen: string) {
  const rows = fen.split(' ')[0].split('/')
  return [
    ...rows.map((r, i) => `${8 - i} ${[...r].flatMap((c) => (Number(c) ? Array<string>(Number(c)).fill('.') : [c])).join(' ')}`),
    '  a b c d e f g h',
  ]
}

function describe(r: LichessRow) {
  const chess = new Chess(r.fen)
  const [first, ...solution] = r.moves.split(' ')
  tryMove(chess, first)
  const fen = chess.fen()
  const checks = chess.moves().filter((m) => /[+#]$/.test(m))
  const line = solution.map((m) => tryMove(chess, m)!.san)
  return [`${r.id}  ${r.rating}`, `${fen.split(' ')[1] === 'w' ? 'White' : 'Black'}: ${line.slice(0, 3).join(' ')}`, ...draw(fen), checks.slice(0, 4).join(' ')]
}

if (what === 'add') {
  const wanted = new Set(rest)
  const old = existsSync(SOURCES_FILE) ? readFileSync(SOURCES_FILE, 'utf8').split('\n').filter(Boolean) : ['# Rows of the Lichess puzzle database (CC0) that the lessons use. Made by: npm run source -- add <id>']
  for (const line of old) wanted.delete(parseRow(line)?.id ?? '')
  const found: string[] = []
  if (wanted.size)
    for await (const line of linesOf(await download()))
      if (wanted.has(line.slice(0, line.indexOf(',')))) {
        found.push(line)
        if (found.length === wanted.size) break
      }
  writeFileSync(SOURCES_FILE, [...old, ...found].join('\n') + '\n')
  const missing = [...wanted].filter((id) => !found.some((l) => l.startsWith(id + ',')))
  console.log(`Added ${found.length}.${missing.length ? ` Not in the file: ${missing.join(' ')}` : ''}`)
  process.exit(missing.length ? 1 : 0)
}

if (!what) {
  console.log('Say which theme: npm run source -- mateIn1 --from 400 --to 900')
  process.exit(1)
}
const rows: LichessRow[] = []
for await (const line of linesOf(await download())) {
  const r = readRow(line)
  if (!r || !r.themes.includes(what) || r.rating < arg('from', 400) || r.rating > arg('to', 900)) continue
  if (r.deviation > 90 || r.popularity < 88 || r.plays < 500 || men(r.fen) > arg('men', 16)) continue
  rows.push(r)
}
rows.sort((a, b) => men(a.fen) - men(b.fen) || a.rating - b.rating)
console.log(`${rows.length} fit.\n`)
const show = rows.slice(arg('skip', 0), arg('skip', 0) + arg('count', 12)).map(describe)
for (let i = 0; i < show.length; i += 4) {
  const group = show.slice(i, i + 4)
  for (let l = 0; l < 12; l++) console.log(group.map((g) => (g[l] ?? '').padEnd(24)).join(''))
  console.log()
}
process.exit(0)
