/**
 * Stockfish for Node scripts.
 *
 * Trap 4 in SPEC.md: starting a second engine through the `stockfish` wrapper in the
 * same process crashes. So every engine here is its own child process, started from
 * the path that findEngine() returns. It is the same lite, single-threaded build the
 * app ships, so the checker and the app never disagree about a position.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { DEPTH } from '../../src/config'
import type { SurveyLine } from '../../src/lib/opponent/features'
import { Survey, surveyCommands } from '../../src/lib/opponent/survey'

const require = createRequire(import.meta.url)
const stockfish = require('stockfish') as { findEngine(name: string): string }

/** Mate scores become a big centipawn number, so moves can be compared on one scale. */
export const MATE_CP = 30000

export type Line = {
  /** Move in UCI form, such as "g1f3". */
  move: string
  /** Centipawns for the side to move. Mates are MATE_CP minus the distance. */
  cp: number
  /** Moves to mate, if the engine sees one. Negative means getting mated. */
  mate?: number
  pv: string[]
}

export class Engine {
  private child: ChildProcessWithoutNullStreams
  private buffer = ''
  private onLine: (line: string) => void = () => {}

  constructor() {
    this.child = spawn(process.execPath, [stockfish.findEngine('lite-single')], { stdio: 'pipe' })
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', (chunk: string) => {
      this.buffer += chunk
      let at: number
      while ((at = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, at).trim()
        this.buffer = this.buffer.slice(at + 1)
        if (line) this.onLine(line)
      }
    })
  }

  private send(command: string) {
    this.child.stdin.write(command + '\n')
  }

  private until(test: (line: string) => boolean, commands: string[], each?: (line: string) => void) {
    return new Promise<string>((resolve) => {
      this.onLine = (line) => {
        each?.(line)
        if (test(line)) resolve(line)
      }
      commands.forEach((c) => this.send(c))
    })
  }

  async init() {
    await this.until((l) => l === 'uciok', ['uci'])
    await this.until((l) => l === 'readyok', ['setoption name Hash value 64', 'isready'])
    return this
  }

  /**
   * Scores moves in a position, best first. `multipv` 256 (the engine's maximum) covers every legal move.
   * The hash is cleared first, so the same question always gets the same answer. `keepHash`
   * skips that for a run of sibling positions, which stays repeatable if their order is fixed.
   */
  async analyse(
    fen: string,
    opts: { depth?: number; multipv?: number; searchmoves?: string[]; keepHash?: boolean } = {},
  ): Promise<Line[]> {
    const { depth = DEPTH.checker, multipv = 1, searchmoves, keepHash = false } = opts
    const lines = new Map<number, Line>()
    await this.until((l) => l === 'readyok', [
      ...(keepHash ? [] : ['ucinewgame']),
      `setoption name MultiPV value ${multipv}`,
      `position fen ${fen}`,
      'isready',
    ])
    await this.until(
      (l) => l.startsWith('bestmove'),
      [`go depth ${depth}${searchmoves ? ' searchmoves ' + searchmoves.join(' ') : ''}`],
      (l) => {
        const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).* pv (.+)$/)
        if (!m) return
        const n = Number(m[4])
        const mate = m[3] === 'mate' ? n : undefined
        const cp = mate === undefined ? n : mate > 0 ? MATE_CP - mate : -MATE_CP - mate
        const pv = m[5].trim().split(/\s+/)
        lines.set(Number(m[2]), { move: pv[0], cp, mate, pv })
      },
    )
    return [...lines.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])
  }

  /** Every legal move the way the app's opponent sees it. */
  async survey(fen: string): Promise<SurveyLine[]> {
    const all = new Survey()
    await this.until(
      (l) => l.startsWith('bestmove'),
      surveyCommands(fen),
      (l) => all.hear(l),
    )
    return all.result()
  }

  quit() {
    this.onLine = () => {}
    this.child.stdin.end('quit\n')
    this.child.kill()
  }
}

/** Runs `work` over `items` on several engines at once and keeps the order of the results. */
export async function withEngines<T, R>(
  items: T[],
  work: (engine: Engine, item: T, index: number) => Promise<R>,
  size = Math.max(1, Math.min(cpus().length, 8)),
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      const engine = await new Engine().init()
      try {
        while (next < items.length) {
          const i = next++
          results[i] = await work(engine, items[i], i)
        }
      } finally {
        engine.quit()
      }
    }),
  )
  return results
}
