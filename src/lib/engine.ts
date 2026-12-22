/** Stockfish in a Web Worker: the lite, single-threaded build, which needs no special server headers. */
import { DEPTH } from '../config'
import type { SurveyLine } from './opponent/features'
import { Survey, surveyCommands } from './opponent/survey'

export type EngineLine = { move: string; cp: number; pv: string[] }

const MATE_CP = 30000
const TIMEOUT_MS = 15000

let worker: Worker | null = null
let hear: (line: string) => void = () => {}
let chain: Promise<unknown> = Promise.resolve()

function start() {
  worker = new Worker(new URL('engine/stockfish-19-lite-single.js', document.baseURI))
  worker.onmessage = (e: MessageEvent<unknown>) => {
    if (typeof e.data === 'string') e.data.split('\n').forEach((l) => hear(l.trim()))
  }
  worker.postMessage('uci')
}

function stop() {
  worker?.terminate()
  worker = null
}

/** Sends commands and listens until the engine names its move. */
function run<T>(commands: string[], each: (line: string) => void, done: (bestmove: string) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!worker) start()
    const timer = setTimeout(() => {
      stop()
      reject(new Error('The engine took too long.'))
    }, TIMEOUT_MS)
    worker!.onerror = () => {
      clearTimeout(timer)
      stop()
      reject(new Error("The engine couldn’t start."))
    }
    hear = (line) => {
      each(line)
      if (!line.startsWith('bestmove')) return
      clearTimeout(timer)
      resolve(done(line.split(/\s+/)[1]))
    }
    commands.forEach((c) => worker!.postMessage(c))
  })
}

function search(fen: string, depth: number): Promise<EngineLine> {
  let best: EngineLine | null = null
  return run(
    ['ucinewgame', 'setoption name MultiPV value 1', `position fen ${fen}`, `go depth ${depth}`],
    (line) => {
      const m = line.match(/^info depth \d+ .*?score (cp|mate) (-?\d+).* pv (.+)$/)
      if (!m) return
      const n = Number(m[2])
      const pv = m[3].trim().split(/\s+/)
      best = { move: pv[0], cp: m[1] === 'cp' ? n : n > 0 ? MATE_CP - n : -MATE_CP - n, pv }
    },
    (move) => (best && best.move === move ? best : { move, cp: best?.cp ?? 0, pv: [move] }),
  )
}

/** Requests wait their turn: there's one engine. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work)
  chain = next.catch(() => {})
  return next
}

/** The best move and the line behind it. */
export const think = (fen: string, depth = DEPTH.app): Promise<EngineLine> => inTurn(() => search(fen, depth))

/** What the engine thinks of every legal move, for the opponent. */
export const survey = (fen: string): Promise<SurveyLine[]> =>
  inTurn(() => {
    const all = new Survey()
    return run(
      surveyCommands(fen),
      (line) => all.hear(line),
      () => all.result(),
    )
  })
