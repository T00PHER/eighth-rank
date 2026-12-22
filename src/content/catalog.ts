/**
 * Every lesson from Pawn to King, by name.
 *
 * Lesson IDs never change and are never reused: saved progress points at them.
 */
import type { RankId } from '../config'
import type { LessonEntry } from './types'

type RankPlan = {
  /** Seven lessons per column, bottom to top. */
  columns: LessonEntry[][]
  /** Ranks that are only topics so far. */
  topics?: string[]
}

export const CATALOG: Record<RankId, RankPlan> = {
  pawn: {
    columns: [
      [
        { id: 'p1', title: 'See the whole board', skills: ['safety'], written: true, practice: { pattern: ['attacks'] } },
        {
          id: 'p2',
          written: true,
          title: 'Is it really free?',
          skills: ['safety'],
          practice: { pattern: ['puzzle'], theme: 'hangingPiece' },
        },
        {
          id: 'p3',
          written: true,
          title: 'The blunder check',
          skills: ['safety'],
          practice: { pattern: ['loses', 'puzzle'], theme: 'defensiveMove' },
        },
        {
          id: 'p4',
          written: true,
          title: 'Good trades and bad trades',
          skills: ['basic', 'hard'],
          practice: { pattern: ['trade'] },
        },
        {
          id: 'p5',
          written: true,
          title: 'Checkmate in one',
          skills: ['mate'],
          practice: { pattern: ['puzzle'], theme: 'mateIn1' },
        },
        {
          id: 'p6',
          written: true,
          title: 'The first ten moves',
          skills: ['safety', 'mate'],
          practice: { pattern: ['opening', 'puzzle'], theme: 'attackingF2F7' },
        },
        {
          id: 'p7',
          written: true,
          title: 'Finish the game',
          skills: ['endgame'],
          practice: { pattern: ['stalemate', 'stalemate', 'playout', 'stalemate'] },
        },
      ],
    ],
  },
  knight: {
    columns: [
      [
        { id: 'n1', title: 'Forks', skills: ['basic'] },
        { id: 'n2', title: 'Pins', skills: ['basic'] },
        { id: 'n3', title: 'Skewers', skills: ['basic'] },
        { id: 'n4', title: 'Discovered attacks and double check', skills: ['hard'] },
        { id: 'n5', title: 'Removing the defender', skills: ['hard'] },
        { id: 'n6', title: 'Back-rank and smothered mates', skills: ['mate'] },
        { id: 'n7', title: 'Mate in two', skills: ['mate'] },
      ],
      [
        { id: 'n8', title: 'King and pawn endgames', skills: ['endgame'] },
        { id: 'n9', title: 'Racing a passed pawn', skills: ['endgame'] },
        { id: 'n10', title: 'King and rook mate', skills: ['endgame', 'mate'] },
        { id: 'n11', title: 'The Italian Game as White', skills: ['safety'] },
        { id: 'n12', title: 'Answering 1.e4 with 1...e5', skills: ['safety'] },
        { id: 'n13', title: 'Answering 1.d4 with 1...d5', skills: ['safety'] },
        { id: 'n14', title: 'Reviewing a game you lost', skills: ['safety'] },
      ],
    ],
  },
  bishop: {
    columns: [
      [
        { id: 'b1', title: 'Choosing candidate moves', skills: ['hard'] },
        { id: 'b2', title: 'Seeing three moves ahead', skills: ['hard'] },
        { id: 'b3', title: 'Deflection and decoys', skills: ['hard'] },
        { id: 'b4', title: 'Overloaded pieces', skills: ['hard'] },
        { id: 'b5', title: 'In-between moves', skills: ['hard'] },
        { id: 'b6', title: 'Attacking the castled king', skills: ['mate'] },
        { id: 'b7', title: 'Finding the only defense', skills: ['safety'] },
      ],
      [
        { id: 'b8', title: 'Weak squares and outposts', skills: ['basic'] },
        { id: 'b9', title: 'Good and bad bishops', skills: ['basic'] },
        { id: 'b10', title: 'Open files and the seventh rank', skills: ['basic'] },
        { id: 'b11', title: 'Isolated, doubled and backward pawns', skills: ['endgame'] },
        { id: 'b12', title: 'Creating a passed pawn', skills: ['endgame'] },
        { id: 'b13', title: 'The Lucena and Philidor rook endgames', skills: ['endgame'] },
        { id: 'b14', title: 'Trading into a won endgame', skills: ['endgame'] },
      ],
    ],
  },
  rook: {
    columns: [[], [], []],
    topics: [
      'Rook endgames in depth',
      'Pawn structures and their plans',
      'A full opening repertoire',
      'Using the clock',
    ],
  },
  queen: {
    columns: [[], [], []],
    topics: [
      'Deep calculation',
      'Stopping the opponent’s plan',
      'Exchange sacrifices',
      'Complex endgames',
      'Converting small advantages',
    ],
  },
  king: {
    columns: [],
    topics: [
      'Studying master games by guessing the next move',
      'Analyzing my own tournament games',
      'Preparing for rated events',
    ],
  },
}

export const ALL_LESSONS: (LessonEntry & { rank: RankId; column: number })[] = (
  Object.entries(CATALOG) as [RankId, RankPlan][]
).flatMap(([rank, plan]) => plan.columns.flatMap((c, column) => c.map((l) => ({ ...l, rank, column }))))

const byId = new Map(ALL_LESSONS.map((l) => [l.id, l]))

export function lessonEntry(id: string) {
  const entry = byId.get(id)
  if (!entry) throw new Error(`No lesson called ${id}`)
  return entry
}

export const isLesson = (id: string) => byId.has(id)

export const lessonsOf = (rank: RankId) => ALL_LESSONS.filter((l) => l.rank === rank)

export const writtenLessons = (rank?: RankId) => ALL_LESSONS.filter((l) => l.written && (!rank || l.rank === rank))

/** Names people read, for the Lichess themes a lesson opens. */
export const THEME_NAMES: Record<string, { name: string; many: string }> = {
  hangingPiece: { name: 'Hanging pieces', many: 'hanging-piece puzzles' },
  defensiveMove: { name: 'Defensive moves', many: 'defense puzzles' },
  mateIn1: { name: 'Mate in one', many: 'mates in one' },
  attackingF2F7: { name: 'Attacks on f2 and f7', many: 'f2 and f7 attacks' },
}

/** The same for drills, which open with the lesson they belong to. */
export const DRILL_NAMES: Record<string, { name: string; many: string }> = {
  attacks: { name: 'What does it attack?', many: 'attack drills' },
  loses: { name: 'Which move loses a piece?', many: 'blunder checks' },
  trade: { name: 'Good trade, bad trade or even?', many: 'trades' },
  opening: { name: 'Which move follows the rules?', many: 'opening moves' },
  stalemate: { name: 'Is this stalemate?', many: 'stalemate checks' },
  playout: { name: 'Finish the game', many: 'finishes' },
}
