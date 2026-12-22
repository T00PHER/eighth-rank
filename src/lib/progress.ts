/**
 * What gets saved.
 *
 * Rules for changing this file: raise SAVE_VERSION, add a step to `migrate`, run `npm run saves`,
 * and never drop or reset anything. Lesson and question IDs never change. New lessons need no
 * change here.
 */
import { PLACEMENT, SKILLS, type RankId, type SkillId } from '../config'
import type { DrillKind, Side } from '../content/types'

export const SAVE_VERSION = 2

export type Rating = { r: number; sd: number; n: number }

/** An answer to a question: an option, a set of squares, or a move. */
export type Answer = { option: number } | { squares: string[] } | { move: string }

export type GateState = {
  round: number
  /** The five concepts, in the order they're asked. */
  order: string[]
  /** Index into `order`. */
  at: number
  question: string
  /** The order the options are shown in, for multiple choice. */
  options?: number[]
  /** What I've picked but not yet submitted, so closing the app loses nothing. */
  draft?: { option?: number; squares?: string[] }
  /**
   * ask: waiting for an answer. right, missed: showing feedback.
   * second: explaining the concept a second way.
   */
  phase: 'ask' | 'right' | 'missed' | 'second'
  answer?: Answer
  /** Concepts answered correctly in this round. */
  passed: string[]
  /** First tries in this round, and how many of them were misses. */
  tried: string[]
  firstMisses: number
}

export type Run = {
  /** Index of the move I have to find (puzzles count both sides' moves). */
  step: number
  misses: number
  /** ask: my turn. wrong: showing what the wrong move costs. solved, shown: finished. */
  phase: 'ask' | 'wrong' | 'solved' | 'shown'
  /** The last thing I did: a move, an option or squares. */
  last?: Answer
  /** Squares or option picked so far. */
  draft?: { option?: number; squares?: string[] }
  /** Play-outs only: every move so far. */
  moves?: string[]
}

export type GuidedState = {
  /** Index of the position. Play-outs come after the positions. */
  at: number
  run: Run
  /** First-try results so far. */
  results: boolean[]
}

export type LessonProgress = {
  /** Parts of the reading that have been on screen since I was last sent to it. */
  readingSeen: string[]
  readingDoneAt?: string
  /** Set when three misses send me back to the reading. */
  sentBack?: boolean
  gate?: GateState
  passedAt?: string
  /** For every question ever shown: when (a counter) and the option order used. */
  asked: Record<string, { n: number; options?: number[] }>
  /** Misses in a row on each concept, for the second explanation. */
  misses: Record<string, number>
  /** Concepts that owe me a second explanation before the next question. */
  secondDue: string[]
  guided?: GuidedState
  guidedDoneAt?: string
  doneAt?: string
  /** Skipped by answering both check questions after the placement test. */
  testedOutAt?: string
}

export type PuzzleItem = {
  type: 'puzzle'
  id: string
  /** The Lichess position, before the opponent's first move. */
  fen: string
  moves: string[]
  rating: number
  skill: SkillId
  theme: string
  themes: string[]
}

export type DrillItem = {
  type: 'drill'
  id: string
  drill: Exclude<DrillKind, 'playout'>
  fen: string
  side: Side
  /** The square, move or options the drill asks about. */
  square?: string
  move?: string
  options?: { move?: string; text: string; right?: boolean; note?: string }[]
  answer?: string[]
  note?: string
}

export type PlayoutItem = { type: 'playout'; id: string; fen: string; side: Side; pieces: 'queen' | 'rooks' }

/** A guided position I was shown the answer to. Its text lives in the lesson. */
export type PositionItem = { type: 'position'; id: string; lesson: string }

export type Item = PuzzleItem | DrillItem | PlayoutItem | PositionItem

/** A run of puzzles or drills: practice, a theme set, reviews, a checkpoint or an exam. */
export type SetState = {
  id: string
  startedAt: string
  items: { item: Item; right?: boolean }[]
  run: Run
  /** Reviews only: everything that was due when the set began. */
  queue?: Item[]
}

export type Review = { item: Item; step: number; due: string }

export type PlacementAnswer = { id: string; rating: number; skill: SkillId; right: boolean }

export type Placement = {
  startedAt: string
  chesscom: number | null
  phase: 'rating' | 'intro' | 'test' | 'check' | 'result'
  /** The skill of each of the 24 puzzles, mixed. */
  plan: SkillId[]
  answers: PlacementAnswer[]
  /** The puzzle on the board. After my try it stays there until I go on. */
  current?: { item: PuzzleItem; run: Run }
  /** The two questions from each lesson I'd be skipping. */
  check?: { lesson: string; question: string; options?: number[]; right?: boolean }[]
  draft?: { option?: number; squares?: string[] }
  /** What I answered to the check question on the screen, until I go on. */
  answer?: Answer
  result?: {
    rating: number
    low: number
    high: number
    /** The rank the rating alone suggests, and the rank after the caps. */
    raw: RankId
    rank: RankId
    skills: Record<SkillId, number>
    first: string | null
  }
}

export type ExamState = {
  startedAt: string
  phase: 'questions' | 'puzzles' | 'result'
  questions: { lesson: string; question: string; options?: number[]; right?: boolean }[]
  draft?: { option?: number; squares?: string[] }
  answer?: Answer
  passed?: boolean
  /** After a failed exam: puzzles still owed in each weak skill before the next try. */
  owed?: Partial<Record<SkillId, number>>
}

export type Refresher = {
  lesson: string
  skill: SkillId
  phase: 'reading' | 'questions' | 'puzzles'
  questions: { question: string; options?: number[]; right?: boolean }[]
  draft?: { option?: number; squares?: string[] }
  answer?: Answer
}

export type GameEnd = 'checkmate' | 'resigned' | 'stalemate' | 'repetition' | 'fifty' | 'material'

export type GameOver = { result: 'win' | 'loss' | 'draw'; how: GameEnd; before: number; after: number }

/** The game against the opponent that's on the board, saved after every move. */
export type Game = {
  id: string
  startedAt: string
  side: Side
  /** The opponent's level when the game began. */
  level: number
  /** Every move so far, both sides, such as "e2e4". */
  moves: string[]
  /** Set once it's finished, until I leave the board. */
  over?: GameOver
}

export type PastGame = Pick<Game, 'id' | 'side' | 'level' | 'moves'> & { at: string; day: string } & Pick<GameOver, 'result' | 'how'>

export type Opponent = {
  /** Lichess rapid scale. Null until the first game. */
  level: number | null
  /** Which side I get: always one, or taking turns. */
  color: Side | 'turns'
}

export type Streak = { count: number; best: number; last: string | null; freezes: number }

export type Session = {
  at: string
  day: string
  kind: 'questions' | 'guided' | 'practice' | 'theme' | 'weak' | 'review' | 'refresher' | 'exam' | 'checkpoint' | 'placement'
  title: string
  right: number
  total: number
  /** The theme or drill practiced, to compare one set with the last. */
  theme?: string
}

export type Today = {
  day: string
  /** What the day is made of, fixed when the day starts. */
  plan: { id: string; kind: 'review' | 'stage' | 'refresher' | 'weak' | 'exam' | 'game'; minutes: number }[]
  done: string[]
}

export type Progress = {
  version: number
  startedAt: string
  /** The Home Screen step: still to do, done, or skipped on purpose. */
  install: 'todo' | 'done'
  rank: RankId
  chesscom: number | null
  /** A real US Chess rating, typed in by me. The only way to King. */
  usChess: number | null
  ratings: { overall: Rating; skills: Record<SkillId, Rating>; early: boolean }
  /** One point a day. */
  ratingLog: { day: string; overall: number }[]
  placement: Placement | null
  placedAt: string | null
  lessons: Record<string, LessonProgress>
  /** Lessons I missed a check question on. They come first on my path. */
  firstUp: string[]
  sets: Record<string, SetState>
  reviews: Review[]
  /** How many rated puzzles I'd done in a skill when it was last refreshed. */
  refreshedAt: Partial<Record<SkillId, number>>
  refresher: Refresher | null
  exams: Partial<Record<RankId, ExamState>>
  /** When each promotion exam was unlocked. It never locks again. */
  examUnlocked: Partial<Record<RankId, string>>
  /** Checkpoints passed, such as "knight-0". */
  checkpoints: Record<string, string>
  /** A promotion I haven't seen yet. */
  promotion: RankId | null
  streak: Streak
  today: Today | null
  sessions: Session[]
  opponent: Opponent
  game: Game | null
  games: PastGame[]
  lastExportAt: string | null
  /** Where I was, so opening the app puts me back there. */
  lastRoute: string | null
  settings: { sound: boolean }
}

/** One row per first try, kept forever. */
export type Attempt = {
  id?: number
  at: string
  day: string
  kind: Item['type']
  ref: string
  right: boolean
  /** The set it was part of, such as "practice:p2". */
  where: string
  theme?: string
  skill?: SkillId
  rating?: number
}

export type State = { p: Progress; attempts: Attempt[] }

export const freshRun = (): Run => ({ step: 0, misses: 0, phase: 'ask' })

export const freshLesson = (): LessonProgress => ({ readingSeen: [], asked: {}, misses: {}, secondDue: [] })

export function freshProgress(now: Date): Progress {
  const start = (): Rating => ({ r: PLACEMENT.startRating, sd: PLACEMENT.startSd, n: 0 })
  return {
    version: SAVE_VERSION,
    startedAt: now.toISOString(),
    install: 'todo',
    rank: 'pawn',
    chesscom: null,
    usChess: null,
    ratings: {
      overall: start(),
      skills: Object.fromEntries(SKILLS.map((s) => [s.id, start()])) as Record<SkillId, Rating>,
      early: true,
    },
    ratingLog: [],
    placement: null,
    placedAt: null,
    lessons: {},
    firstUp: [],
    sets: {},
    reviews: [],
    refreshedAt: {},
    refresher: null,
    exams: {},
    examUnlocked: {},
    checkpoints: {},
    promotion: null,
    streak: { count: 0, best: 0, last: null, freezes: 0 },
    today: null,
    sessions: [],
    opponent: { level: null, color: 'turns' },
    game: null,
    games: [],
    lastExportAt: null,
    lastRoute: null,
    settings: { sound: true },
  }
}

/** A lesson's progress, created the first time it's needed. */
export const lessonOf = (p: Progress, id: string): LessonProgress => (p.lessons[id] ??= freshLesson())

/** Reads a lesson without creating it. */
export const peekLesson = (p: Progress, id: string): LessonProgress => p.lessons[id] ?? freshLesson()

/** What turns a save of each version into the next one. */
const steps: Record<number, (p: Progress) => Progress> = {
  // Placement puzzles became runs, like all the others. `played` held my moves and the replies.
  // Right moves are kept. After a wrong one the puzzle starts over: version 1 hadn't told me yet.
  1: (p) => {
    if (!p.placement?.current) return p
    const { item, played, missed } = p.placement.current as unknown as { item: PuzzleItem; played: string[]; missed: boolean }
    const step = missed ? 0 : 2 * Math.ceil(played.length / 2)
    return { ...p, placement: { ...p.placement, current: { item, run: { ...freshRun(), step } } } }
  },
}

/**
 * Brings an older save up to date, one version at a time. Fields it doesn't know are kept, so a
 * save that has passed through a newer app survives too.
 */
export function migrate(saved: Progress, now: Date): Progress {
  if (typeof saved?.version !== 'number') throw new Error("This file doesn’t hold Eighth Rank progress.")
  if (saved.version > SAVE_VERSION)
    throw new Error('This progress was saved by a newer version of the app. Update the app, then try again.')
  for (let v = saved.version; v < SAVE_VERSION; v++) saved = steps[v]?.(saved) ?? saved
  const base = freshProgress(now)
  return {
    ...base,
    ...saved,
    version: SAVE_VERSION,
    ratings: { ...base.ratings, ...saved.ratings, skills: { ...base.ratings.skills, ...saved.ratings?.skills } },
    streak: { ...base.streak, ...saved.streak },
    settings: { ...base.settings, ...saved.settings },
    opponent: { ...base.opponent, ...saved.opponent },
  }
}
