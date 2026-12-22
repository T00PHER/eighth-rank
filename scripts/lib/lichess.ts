/** Reading the Lichess puzzle file and choosing which puzzles the app keeps. */
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Readable, type Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import * as zlib from 'node:zlib'
import { PUZZLE_SET, SKILLS, type SkillId } from '../../src/config'
import { Chess, tryMove } from '../../src/lib/chess'
import type { Row } from '../../src/lib/puzzles'

export const SOURCE_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'
export const CACHE = fileURLToPath(new URL('../../.cache/', import.meta.url))
export const LOCAL_FILE = CACHE + 'lichess_db_puzzle.csv.zst'

export type LichessRow = {
  id: string
  fen: string
  moves: string
  rating: number
  deviation: number
  popularity: number
  plays: number
  themes: string[]
  url: string
}

/** PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags */
export function readRow(line: string): LichessRow | null {
  const c = line.split(',')
  if (c.length < 9 || c[0] === 'PuzzleId') return null
  return {
    id: c[0],
    fen: c[1],
    moves: c[2],
    rating: +c[3],
    deviation: +c[4],
    popularity: +c[5],
    plays: +c[6],
    themes: c[7].split(' '),
    url: c[8],
  }
}

/** A puzzle belongs to the first skill that matches one of its themes. */
export function fileUnder(themes: string[]): SkillId | null {
  return SKILLS.find((s) => s.themes.some((t) => themes.includes(t)))?.id ?? null
}

const SAFETY = SKILLS.find((s) => s.id === 'safety')!.themes

/**
 * What a puzzle practices. One that ends in mate is about the mate, even when it takes a loose
 * piece on the way. It stays filed where Lichess's themes put it, but no hanging-piece set
 * serves it.
 */
export const practiced = (themes: string[]) =>
  themes.includes('mate') ? themes.filter((t) => !SAFETY.includes(t)) : themes

const KEPT_THEMES = new Set([...SKILLS.flatMap((s) => s.themes), ...PUZZLE_SET.lessonThemes])

export const toRow = (r: LichessRow): Row => [
  r.id,
  r.fen,
  r.moves,
  r.rating,
  practiced(r.themes)
    .filter((t) => KEPT_THEMES.has(t))
    .join(' '),
]

/** Every move in the solution has to be legal. */
export function isPlayable(r: Pick<LichessRow, 'fen' | 'moves'>) {
  try {
    const chess = new Chess(r.fen)
    return r.moves.split(' ').every((m) => tryMove(chess, m) !== null)
  } catch {
    return false
  }
}

/** Downloads the file once and keeps it in .cache, so later runs work without the network. */
export async function download() {
  if (existsSync(LOCAL_FILE)) return LOCAL_FILE
  mkdirSync(CACHE, { recursive: true })
  console.log(`Downloading ${SOURCE_URL}`)
  const res = await fetch(SOURCE_URL)
  if (!res.ok || !res.body) throw new Error(`Lichess answered ${res.status}`)
  const part = LOCAL_FILE + '.part'
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part))
  const size = Number(res.headers.get('content-length'))
  if (size && statSync(part).size !== size) throw new Error('The download stopped early. Run it again.')
  renameSync(part, LOCAL_FILE)
  return LOCAL_FILE
}

type Unzip = (data: Buffer, done: (error: Error | null, data: Buffer) => void) => void

/**
 * Lichess packs its big files as many small zstd frames, each behind a 12-byte note that says
 * how long the next one is. Node's own stream stops after the first note, so this reads the
 * notes and unpacks frame by frame, a few at once.
 */
async function* frames(raw: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  const unzip = promisify((zlib as unknown as { zstdDecompress: Unzip }).zstdDecompress)
  let have: Buffer[] = []
  let size = 0
  const ready: Promise<Buffer>[] = []
  for await (const chunk of raw) {
    have.push(chunk)
    size += chunk.length
    for (;;) {
      if (size < 12) break
      if (have[0].length < 12) have = [Buffer.concat(have)]
      if (have[0].readUInt32LE(0) !== NOTE) throw new Error('This isn’t the way Lichess packs its files.')
      const need = 12 + have[0].readUInt32LE(8)
      if (size < need) break
      const all = Buffer.concat(have)
      const work = unzip(all.subarray(12, need))
      work.catch(() => {})
      ready.push(work)
      have = [all.subarray(need)]
      size -= need
    }
    while (ready.length > 3) yield await ready.shift()!
  }
  for (const r of ready) yield await r
}

const NOTE = 0x184d2a50

/** Unpacks a .zst stream, however it was packed. */
export async function* unpacked(raw: Readable): AsyncGenerator<Buffer> {
  const chunks = raw[Symbol.asyncIterator]() as AsyncIterator<Buffer>
  const first = await chunks.next()
  if (first.done) return
  const again = async function* () {
    yield first.value
    for (;;) {
      const next = await chunks.next()
      if (next.done) return
      yield next.value
    }
  }
  const stream = (zlib as { createZstdDecompress?: () => Transform }).createZstdDecompress
  if (!stream) {
    // Node before 22.15 can't read zstd by itself.
    const child = spawn('zstd', ['-dc'], { stdio: ['pipe', 'pipe', 'inherit'] })
    child.on('error', () => {
      console.error('This needs Node 22.15 or newer, or the zstd tool (brew install zstd).')
      process.exit(1)
    })
    child.stdin.on('error', () => {})
    Readable.from(again()).pipe(child.stdin)
    yield* child.stdout
  } else if (first.value.length >= 12 && first.value.readUInt32LE(0) === NOTE) yield* frames(again())
  else yield* Readable.from(again()).pipe(stream())
}

/** The decompressed lines of the file. */
export function linesOf(file: string) {
  const raw = createReadStream(file, { highWaterMark: 1 << 20 })
  return createInterface({ input: file.endsWith('.zst') ? Readable.from(unpacked(raw)) : raw, crlfDelay: Infinity })
}

/** A repeatable shuffle: the same file always gives the same puzzles. */
export function hash(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  return (h ^ (h >>> 15)) >>> 0
}

/** Keeps the `size` rows with the lowest hash, without holding the whole file in memory. */
export class Sample {
  private rows: { h: number; row: LichessRow }[] = []
  constructor(private size: number) {}
  add(row: LichessRow) {
    this.rows.push({ h: hash(row.id), row })
    if (this.rows.length > this.size * 4) this.trim()
  }
  private trim() {
    this.rows.sort((a, b) => a.h - b.h)
    this.rows.length = Math.min(this.rows.length, this.size)
  }
  take() {
    this.trim()
    return this.rows.map((r) => r.row)
  }
}
