import type { SkillId } from '../config'

export type Side = 'w' | 'b'

/**
 * A machine-checkable line. Every claim a lesson makes about a position has one beside it, and
 * `npm run check:content` recomputes all of them with chess.js and Stockfish.
 * Moves are written the normal way ("Nf3"), except in `accept`, which uses "g1f3".
 */
export type Check = {
  /** The position the claims are about. Leave out for the board beside the text. */
  fen?: string
  /** The same, written as moves from the start or a puzzle: "e4 e5 Nf3". */
  from?: string
  /** Moves played from that position before the claims apply. */
  after?: string
  /** Who bears on a square, both colors, the whole list. */
  attackers?: Record<string, { white?: string[]; black?: string[] }>
  /** Pieces listed under `attackers` that can't really capture there, because they're pinned. */
  pinned?: string[]
  /** Every square a piece attacks: empty squares and enemy pieces. */
  attacks?: Record<string, string[]>
  /** Every square a piece can legally move to. */
  canMove?: Record<string, string[]>
  /** What stands on a square, such as "white knight" or "empty". */
  on?: Record<string, string>
  legalMoves?: number
  /** The complete list of accepted moves: within 200 centipawns of the best. */
  accept?: string[]
  /** How many moves are accepted and how many aren't. */
  counts?: { keep: number; lose: number }
  /** Moves that are accepted, or that fall more than 300 behind. */
  keeps?: string[]
  loses?: string[]
  /** The complete list of moves that give checkmate. */
  mates?: string[]
  state?: 'checkmate' | 'stalemate' | 'check' | 'quiet'
  /** The opponent's best reply to a move. Needed for every wrong move the text explains. */
  reply?: Record<string, string>
  /** Points of material on the board. */
  material?: { white: number; black: number }
  /** What a capture wins or loses in points once every capture on that square is played out. */
  trade?: Record<string, number>
  /** The engine's verdict: a side is winning at 300 centipawns or more, level within 100. */
  verdict?: 'white' | 'black' | 'level'
}

export type Position = {
  fen: string
  /** Where it came from: moves from the start, or "puzzle uviK0". The checker replays it. */
  from: string
  /** Whose side I'm on. The board is turned to match. */
  side: Side
  /** Arrows such as "d1d4", and squares to ring. */
  arrows?: string[]
  marks?: string[]
}

export type Block =
  | { id: string; kind: 'text'; text: string; check?: Check[] }
  | ({ id: string; kind: 'board'; caption: string; check?: Check[] } & Position)
  /** The last block: one thing to do in my next real game. */
  | { id: string; kind: 'do'; text: string }

type Ask = Position & {
  /** Never changes once it's written: saved progress points at it. */
  id: string
  ask: string
  /** Why the right answer is right. Shown after every answer. */
  why: string
  check?: Check[]
}

export type ChoiceQuestion = Ask & {
  kind: 'choice'
  /** The first option is the right one. Each wrong one says which beginner's mistake it is. */
  options: [string, ...{ text: string; wrong: string }[]]
}

export type TapQuestion = Ask & {
  kind: 'tap'
  answer: string[]
  /** What a right square has in common, so a wrong tap can be explained. */
  rule:
    | { type: 'attackers'; of: string; color: Side }
    | { type: 'attacks'; from: string }
    /** The enemy pieces and pawns among those squares. */
    | { type: 'targets'; from: string }
    /** Every piece and pawn of one color that the other side attacks. */
    | { type: 'hit'; color: Side }
    /** Pieces, not pawns or the king, that nothing of their own color defends. */
    | { type: 'undefended'; color: Side }
    /** Every square the king there can still step to. It's his move. */
    | { type: 'steps'; from: string }
    /** Every square where my piece there would leave the other side in stalemate. */
    | { type: 'stalemates'; from: string }
    | { type: 'list' }
  /** For type "list", or to say something better than the computed reason. */
  wrong?: Record<string, string>
}

export type PlayQuestion = Ask & {
  kind: 'play'
  accept: string[]
  /** The task is checkmate, so only checkmate counts. */
  mate?: boolean
  /** Coach text for likely wrong moves, written the normal way: { Nc6: "..." }. */
  wrong?: Record<string, string>
}

export type Question = ChoiceQuestion | TapQuestion | PlayQuestion

export type Concept = {
  id: string
  name: string
  /** The reading block that covers it. */
  para: string
  questions: Question[]
  /** A second explanation with a simpler position, for the third miss. */
  secondWay: Position & { text: string; check?: Check[] }
}

export type GuidedStep = {
  /** What the coach says before this move. The first step uses the position's own text. */
  say?: string
  accept: string[]
  mate?: boolean
  /** One sentence on why it works: one text for every accepted move, or one per move. */
  right: string | Record<string, string>
  wrong?: Record<string, string>
  /** The opponent's answer that leads to the next step. */
  then?: string
  check?: Check[]
}

export type Guided = Position & {
  id: string
  say: string
  steps: GuidedStep[]
}

/** A position played out against the engine at the end of the guided lesson. */
export type Playout = Position & {
  id: string
  say: string
  goal: 'mate'
}

export type DrillKind = 'attacks' | 'loses' | 'trade' | 'opening' | 'stalemate' | 'playout'

export type Lesson = {
  id: string
  /** Shown under the title. */
  about: string
  reading: Block[]
  /** The one-minute version, for a refresher. */
  short: Block[]
  concepts: Concept[]
  guided: Guided[]
  playouts?: Playout[]
}

/** What ten rounds of practice are made of, in a repeating pattern. */
export type PracticePlan = {
  pattern: ('puzzle' | DrillKind)[]
  /** The Lichess theme behind the puzzles. */
  theme?: string
}

export type LessonEntry = {
  id: string
  title: string
  /** Skills this lesson covers, main one first. */
  skills: SkillId[]
  /** True once the lesson is written and checked. */
  written?: boolean
  practice?: PracticePlan
}

/**
 * Wrong moves worked out ahead of time by Stockfish: position, then move, then the score it
 * leaves me with and the line that follows, opponent's best reply first.
 */
export type ReplyTable = Record<string, { best: number; moves: Record<string, [score: number, line: string]> }>
