/**
 * npm run lab -- <file>
 *
 * A workbench for writing lessons. Nothing about a position may come from memory, so
 * positions are played out here first and the text is written from what comes back.
 *
 * Each line of the file is "name: moves", "name: fen <FEN>" or "name: puzzle <id>".
 * Add "| d4 e5" to list who attacks those squares and "| all" to see every move.
 */
import { readFileSync } from 'node:fs'
import { Chess, matingMoves, playUci, type Square } from '../src/lib/chess'
import { withEngines, type Engine } from './lib/engine'
import { judge, replies, wrongMoves } from './lib/judge'
import { fenFrom } from './lib/source'

const [file, ...flags] = process.argv.slice(2)
const quick = flags.includes('--quick')
const jobs = readFileSync(file, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    const [head, extra = ''] = l.split('|').map((s) => s.trim())
    const at = head.indexOf(':')
    return { name: head.slice(0, at), source: head.slice(at + 1).trim(), extra: extra.split(/\s+/).filter(Boolean) }
  })

const sanOf = (fen: string, pv: string[]) => {
  const chess = new Chess(fen)
  return pv
    .map((u) => {
      try {
        return chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san
      } catch {
        return '?'
      }
    })
    .join(' ')
}

/** Prints a report as soon as it's ready, so a long list shows something early. */
const say = (text: string) => console.log(text)

await withEngines(jobs, async (engine, job) => say(await report(engine, job)))
process.exit(0)

async function report(engine: Engine, job: (typeof jobs)[number]): Promise<string> {
  const out: string[] = []
  let fen: string
  try {
    fen = fenFrom(job.source)
  } catch (e) {
    return `== ${job.name}\n   ILLEGAL: ${(e as Error).message}`
  }
  const chess = new Chess(fen)
  out.push(`== ${job.name}\n   ${fen}`)
  out.push(
    chess
      .ascii()
      .split('\n')
      .slice(1, 9)
      .map((l) => '   ' + l)
      .join('\n'),
  )
  for (const s of job.extra.filter((x) => x !== 'all'))
    out.push(`   ${s}: white ${chess.attackers(s as Square, 'w').join(' ') || '-'} / black ${chess.attackers(s as Square, 'b').join(' ') || '-'}`)
  const mates = matingMoves(fen)
  if (chess.isGameOver()) return out.concat(chess.isCheckmate() ? '   CHECKMATE' : '   DRAW/STALEMATE').join('\n')
  if (mates.length) out.push(`   mate in one: ${mates.map((m) => sanOf(fen, [m])).join(' ')}`)
  if (quick) return out.join('\n')
  const v = await judge(engine, fen)
  out.push(`   legal ${v.legal}  best ${v.best}  accept ${v.accept.length}: ${v.lines.filter((l) => v.accept.includes(l.move)).map((l) => `${sanOf(fen, [l.move])}(${l.cp - v.best}) ${l.move}`).join(', ')}`)
  out.push(v.unclear.length ? `   UNCLEAR: ${v.lines.filter((l) => v.unclear.includes(l.move)).map((l) => `${sanOf(fen, [l.move])}(${l.cp - v.best})`).join(', ')}` : '   clear')
  out.push(`   best line: ${sanOf(fen, v.lines[0].pv.slice(0, 7))}`)
  if (job.extra.includes('all')) {
    const table = await replies(engine, fen, wrongMoves(fen, mates.length ? mates : v.accept), v.best)
    out.push('   wrong: ' + Object.entries(table).map(([u, r]) => `${sanOf(fen, [u])} -${r.loss} [${r.pv ? sanOf(playUci(fen, u)!.fen, r.pv.split(' ')) : 'over'}]`).join(' ; '))
  }
  return out.join('\n')
}
