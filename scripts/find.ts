/**
 * npm run find -- [--kinds take,save,mate,parry,pinned,bait] [--limit 1600] [--out .cache/pool.jsonl]
 *
 * Looks for positions a lesson can use. It plays one more legal move (often a beginner's
 * mistake) after every position in src/content/sources/openings.txt, then keeps the boards where
 * the verdict is clear: every move is either within 200 centipawns of the best or more than 300 behind.
 * Writes one JSON line per position. Read them with a small script, then write the lesson around them.
 *
 * mate: checkmate in one. parry: they threaten checkmate in one. take: a piece is free. save: one of
 * mine is attacked. pinned: a piece only looks defended. bait: a free piece that costs more than it wins.
 */
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs'
import { Chess, legalUci, matingMoves, other, playUci, SQUARES, takersOf, turnOf } from '../src/lib/chess'
import { gainOn, tradeValue } from '../src/lib/explain'
import { seeded, shuffle } from '../src/lib/random'
import { withEngines } from './lib/engine'
import { judge } from './lib/judge'
import { fenAfter, openings } from './lib/source'

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(`--${name}`)
  return at > 0 ? process.argv[at + 1] : fallback
}
const limit = Number(arg('limit', '1600'))
const out = arg('out', '.cache/pool.jsonl')
const seed = Number(arg('seed', '1'))
const maxPly = Number(arg('plies', '15'))
const kinds = arg('kinds', 'mate,parry,take,save').split(',')

export type Found = {
  kind: string
  from: string
  fen: string
  me: 'w' | 'b'
  last: string
  accept: string[]
  best: string
  gap: number
  score: number
  hanging: string[]
}

/** The same board with the other side to move, or null when that isn't legal. */
function passed(fen: string): string | null {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  const flipped = parts.join(' ')
  try {
    const chess = new Chess(flipped)
    return new Chess(fen).isCheck() ? null : chess.fen()
  } catch {
    return null
  }
}

/** Squares where the side to move can win at least two points by capturing. */
function wins(fen: string): string[] {
  const chess = new Chess(fen)
  const theirs = SQUARES.filter((s) => chess.get(s) && chess.get(s)!.color !== chess.turn())
  return theirs.filter((s) => gainOn(chess, s) >= 2)
}

type Candidate = { kind: string; from: string; fen: string; hanging: string[]; last: string }

const tries: { sans: string[]; uci: string; base: string }[] = []
for (const sans of openings().values()) {
  for (let n = 3; n <= Math.min(sans.length, maxPly); n++) {
    const base = fenAfter(sans.slice(0, n).join(' '))
    for (const uci of legalUci(base)) tries.push({ sans: sans.slice(0, n), uci, base })
  }
}

/** Captures that win something because every defender is pinned. */
function pinnedWins(fen: string): string[] {
  const chess = new Chess(fen)
  return SQUARES.filter((s) => {
    if (chess.get(s)?.color !== other(chess.turn())) return false
    const from = takersOf(chess, s)[0]
    const after = from && playUci(fen, from + s)
    if (!after) return false
    const next = new Chess(after.fen)
    const looks = next.attackers(s, next.turn()).filter((q) => next.get(q)!.type !== 'k')
    return looks.length > 0 && takersOf(next, s).length === 0
  })
}

/** Captures that look like they win something, with an answer that wins back more. UCI. */
function baits(fen: string): string[] {
  return new Chess(fen)
    .moves({ verbose: true })
    .filter((m) => m.captured)
    .map((m) => m.from + m.to + (m.promotion ?? ''))
    .filter((uci) => {
      const gain = tradeValue(fen, uci)
      if (gain < 1) return false
      const after = playUci(fen, uci)!.fen
      if (matingMoves(after).length) return true
      const chess = new Chess(after)
      return SQUARES.some((s) => chess.get(s)?.color === other(chess.turn()) && gainOn(chess, s) >= gain + 2)
    })
}

/** What the side to move has to do, if there's one thing to do. */
function classify(fen: string): { kind: string; hanging: string[] } | null {
  if (kinds.includes('pinned') || kinds.includes('bait')) {
    if (matingMoves(fen).length) return null
    const pins = kinds.includes('pinned') ? pinnedWins(fen) : []
    if (pins.length === 1) return { kind: 'pinned', hanging: pins }
    const bait = kinds.includes('bait') ? baits(fen) : []
    return bait.length === 1 ? { kind: 'bait', hanging: bait } : null
  }
  if (matingMoves(fen).length) return { kind: 'mate', hanging: [] }
  const mine = wins(fen)
  const pass = passed(fen)
  if (pass && matingMoves(pass).length) return { kind: 'parry', hanging: [] }
  const theirs = pass ? wins(pass) : []
  if (mine.length === 1 && theirs.length === 0) return { kind: 'take', hanging: mine }
  if (mine.length === 0 && theirs.length === 1) return { kind: 'save', hanging: theirs }
  return null
}

const groups = new Map<string, Candidate[]>(kinds.map((k) => [k, []]))
const quota = Math.ceil(limit / kinds.length)
const seen = new Set<string>()
const started = Date.now()
for (const t of shuffle(tries, seeded(seed))) {
  if ([...groups.values()].every((g) => g.length >= quota) || Date.now() - started > 90_000) break
  const next = playUci(t.base, t.uci)!
  const key = next.fen.split(' ').slice(0, 3).join(' ')
  if (seen.has(key)) continue
  seen.add(key)
  if (new Chess(next.fen).isGameOver()) continue
  const c = classify(next.fen)
  const group = c && groups.get(c.kind)!
  if (group && group.length < quota)
    group.push({ ...c, from: [...t.sans, next.move.san].join(' '), fen: next.fen, last: next.move.san })
}
console.log(`${tries.length} boards, ${seen.size} looked at. ${[...groups].map(([k, v]) => `${k}: ${v.length}`).join(', ')}`)
const chosen = [...groups.values()].flat()

mkdirSync(new URL('../.cache/', import.meta.url), { recursive: true })
writeFileSync(out, '')
// Bait is judged by what to avoid, so the good moves may be many.
const most = kinds.includes('bait') ? 40 : 12
let kept = 0
let done = 0
await withEngines(shuffle(chosen, seeded(seed)), async (engine, c) => {
  done++
  if (done % 200 === 0) console.log(`${done}/${chosen.length}, kept ${kept}`)
  const quick = await judge(engine, c.fen, 3, 10)
  if (quick.unclear.length > 1 || quick.accept.length > most) return
  const v = await judge(engine, c.fen, quick.accept.length)
  if (v.unclear.length || v.accept.length > most) return
  // Bait has to be wrong to take, and a pinned defender has to make the capture right.
  if (c.kind === 'bait' && v.accept.includes(c.hanging[0])) return
  if (c.kind === 'pinned' && !v.accept.some((u) => u.slice(2, 4) === c.hanging[0])) return
  const best = v.lines[0]
  const found: Found = {
    kind: c.kind,
    from: c.from,
    fen: c.fen,
    me: turnOf(c.fen),
    last: c.last,
    accept: v.lines.filter((l) => v.accept.includes(l.move)).map((l) => playUci(c.fen, l.move)!.move.san),
    best: best.pv.slice(0, 6).join(' '),
    gap: v.accept.length < v.lines.length ? best.cp - v.lines[v.accept.length].cp : 0,
    score: best.cp,
    hanging: c.hanging,
  }
  kept++
  appendFileSync(out, JSON.stringify(found) + '\n')
}, Number(arg('engines', '4')))
console.log(`Kept ${kept} of ${chosen.length}`)
process.exit(0)
