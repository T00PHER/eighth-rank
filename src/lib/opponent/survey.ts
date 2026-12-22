/** Reads the engine's opinion of every legal move from its own output. Shared by the app and the scripts. */
import type { SurveyLine } from './features'

/** How far the opponent's engine looks. Deep enough to know what each move costs, quick on a phone. */
export const SURVEY_DEPTH = 6
/** The engine's maximum, and more than any position has moves. */
export const SURVEY_LINES = 256

const MATE_CP = 30000
const INFO = /^info depth (\d+) .*?multipv \d+ score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*? pv (\S+)/

export class Survey {
  private moves = new Map<string, SurveyLine>()

  hear(line: string) {
    const m = line.match(INFO)
    if (!m) return
    const n = Number(m[3])
    const cp = m[2] === 'cp' ? n : n > 0 ? MATE_CP - n : -MATE_CP - n
    const known = this.moves.get(m[4])
    // The engine looks one move deep first, then two, and so on. The first score is the glance.
    if (known) known.deep = cp
    else this.moves.set(m[4], { move: m[4], glance: cp, deep: cp })
  }

  result = (): SurveyLine[] => [...this.moves.values()]
}

/** What to send for one position. */
export const surveyCommands = (fen: string) => [
  'ucinewgame',
  `setoption name MultiPV value ${SURVEY_LINES}`,
  `position fen ${fen}`,
  `go depth ${SURVEY_DEPTH}`,
]
