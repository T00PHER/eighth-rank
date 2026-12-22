/** Real rated games from the Lichess database (CC0): downloading a slice, and reading the PGN. */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { CACHE, unpacked } from '../lib/lichess'

export const DIR = CACHE + 'opponent/'
export const GAMES = DIR + 'games.jsonl'

export type Played = {
  /** Both players' ratings. */
  w: number
  b: number
  /** Moves in normal notation, and the seconds each player had left after each. */
  moves: string[]
  clocks: (number | null)[]
}

/** Months are published early in the month that follows, so last month's file is always there. */
export function monthUrl(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  return `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`
}

/** How many games to keep near each rating. Games near the top and bottom are rarer. */
export const PER_BAND = 9000
export const BAND = 200
export const bandOf = (rating: number) => Math.floor(rating / BAND) * BAND
const BANDS = [600, 800, 1000, 1200, 1400, 1600, 1800, 2000]

/** One game's headers and move text, if it's a rapid game between two people near the same rating. */
export function readGame(head: Map<string, string>, text: string): Played | null {
  if (!/rapid/i.test(head.get('Event') ?? '') || /casual/i.test(head.get('Event')!)) return null
  if (head.get('WhiteTitle') === 'BOT' || head.get('BlackTitle') === 'BOT') return null
  if (!/^(Normal|Time forfeit)$/.test(head.get('Termination') ?? 'Normal')) return null
  const [base] = (head.get('TimeControl') ?? '').split('+').map(Number)
  if (!(base >= 600)) return null
  const w = Number(head.get('WhiteElo'))
  const b = Number(head.get('BlackElo'))
  if (!w || !b || Math.abs(w - b) > 200) return null
  const moves: string[] = []
  const clocks: (number | null)[] = []
  const tokens = text.match(/\{[^}]*\}|[^\s{}]+/g) ?? []
  for (const t of tokens) {
    if (t[0] === '{') {
      const c = t.match(/%clk (\d+):(\d+):(\d+)/)
      if (c && moves.length) clocks[moves.length - 1] = Number(c[1]) * 3600 + Number(c[2]) * 60 + Number(c[3])
    } else if (/^[a-hKQRBNO]/.test(t)) {
      moves.push(t.replace(/[?!]+$/, ''))
      clocks.push(null)
    }
  }
  return moves.length >= 12 ? { w, b, moves, clocks } : null
}

/** Reads games from lines of PGN, one after another. */
export async function* gamesIn(lines: AsyncIterable<string>): AsyncGenerator<Played | null> {
  let head = new Map<string, string>()
  for await (const line of lines) {
    if (line[0] === '[') {
      const m = line.match(/^\[(\w+) "(.*)"\]$/)
      if (m) head.set(m[1], m[2])
    } else if (line.trim()) {
      yield readGame(head, line)
      head = new Map()
    }
  }
}

/** Fills .cache/opponent/games.jsonl, reading only as much of the month's file as it takes. */
export async function fetchGames(from?: string) {
  if (existsSync(GAMES)) return
  mkdirSync(DIR, { recursive: true })
  const url = from ?? monthUrl()
  console.log(`Reading games from ${url}`)
  let raw: Readable
  let abort = () => {}
  if (url.startsWith('http')) {
    const stop = new AbortController()
    abort = () => stop.abort()
    const res = await fetch(url, { signal: stop.signal })
    if (!res.ok || !res.body) throw new Error(`Lichess answered ${res.status}`)
    raw = Readable.fromWeb(res.body as never)
  } else raw = createReadStream(url)
  let bytes = 0
  let done = false
  const counted = async function* () {
    try {
      for await (const chunk of raw as AsyncIterable<Buffer>) {
        bytes += chunk.length
        yield chunk
      }
    } catch (e) {
      // Whatever arrived before the line dropped is still good.
      if (!done) console.log(`The download stopped early: ${(e as Error).message}`)
    }
  }
  const input = url.endsWith('.zst') ? Readable.from(unpacked(Readable.from(counted()))) : raw
  const out = createWriteStream(GAMES + '.part')
  const kept = Object.fromEntries(BANDS.map((b) => [b, 0]))
  let seen = 0
  const began = Date.now()
  for await (const g of gamesIn(createInterface({ input, crlfDelay: Infinity }))) {
    seen++
    if (seen % 200000 === 0)
      console.log(`  ${seen} games, ${Math.round(bytes / 1e6)} MB, ${Math.round((Date.now() - began) / 1000)}s: ${BANDS.map((b) => `${b}:${kept[b]}`).join(' ')}`)
    if (!g) continue
    const band = bandOf((g.w + g.b) / 2)
    if (!(band in kept) || kept[band] >= PER_BAND) continue
    kept[band]++
    if (!out.write(JSON.stringify(g) + '\n')) await once(out, 'drain')
    if (Object.values(kept).every((n) => n >= PER_BAND) || (url.startsWith('http') && bytes > LIMIT)) break
  }
  done = true
  abort()
  out.end()
  await once(out, 'finish')
  renameSync(GAMES + '.part', GAMES)
  writeFileSync(DIR + 'source.txt', url.split('/').pop()!)
  console.log(`Kept ${Object.values(kept).reduce((a, b) => a + b, 0)} of ${seen} games: ${BANDS.map((b) => `${b}:${kept[b]}`).join(' ')}`)
}

/** Stop here even if a band isn't full. */
const LIMIT = 7e8

/** The month the games came from, such as "November 2026". */
export function gamesMonth() {
  const [, year, month] = readFileSync(DIR + 'source.txt', 'utf8').match(/(\d{4})-(\d{2})/) ?? []
  if (!year) return 'games file given by hand'
  return new Date(Date.UTC(+year, +month - 1, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export const loadGames = (): Played[] =>
  readFileSync(GAMES, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Played)
