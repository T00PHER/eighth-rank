/**
 * Every number that tunes the trainer lives in this file.
 *
 * The rank cut-offs are starting guesses (SPEC.md, "Ranks"). Change them here and the
 * whole app follows. Nothing here may ever reset saved progress.
 */

export type RankId = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
export type SkillId = 'safety' | 'mate' | 'basic' | 'hard' | 'endgame'

export type Rank = {
  id: RankId
  name: string
  /** Lowest app rating (Lichess puzzle scale) for this rank. */
  min: number
  /** Lowest chess.com rapid rating that suggests this rank. Rough. */
  chesscomMin: number
  /** Seven lessons per column. King is open-ended. */
  columns: number
}

export const RANKS: Rank[] = [
  { id: 'pawn', name: 'Pawn', min: 0, chesscomMin: 0, columns: 1 },
  { id: 'knight', name: 'Knight', min: 1000, chesscomMin: 700, columns: 2 },
  { id: 'bishop', name: 'Bishop', min: 1300, chesscomMin: 1100, columns: 2 },
  { id: 'rook', name: 'Rook', min: 1600, chesscomMin: 1500, columns: 3 },
  { id: 'queen', name: 'Queen', min: 1900, chesscomMin: 1850, columns: 3 },
  { id: 'king', name: 'King', min: 2200, chesscomMin: 2200, columns: 0 },
]

export const LESSONS_PER_COLUMN = 7

/** King is earned with a real over-the-board rating, never with puzzles. */
export const KING_US_CHESS_RATING = 2200

export type Skill = { id: SkillId; name: string; covers: string; themes: string[]; inPlacement: number }

/** Order matters: a puzzle is filed under the first skill that matches one of its themes. */
export const SKILLS: Skill[] = [
  {
    id: 'safety',
    name: 'Safety',
    covers: 'Hanging pieces and defense',
    themes: ['hangingPiece', 'trappedPiece', 'defensiveMove'],
    inPlacement: 5,
  },
  {
    id: 'mate',
    name: 'Checkmate',
    covers: 'Mates in one, two and three',
    themes: ['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate'],
    inPlacement: 5,
  },
  {
    id: 'basic',
    name: 'Basic tactics',
    covers: 'Forks, pins and skewers',
    themes: ['fork', 'pin', 'skewer'],
    inPlacement: 5,
  },
  {
    id: 'hard',
    name: 'Harder tactics',
    covers: 'Discovered attacks, deflection and more',
    themes: [
      'discoveredAttack',
      'discoveredCheck',
      'doubleCheck',
      'capturingDefender',
      'deflection',
      'attraction',
      'interference',
      'intermezzo',
    ],
    inPlacement: 4,
  },
  {
    id: 'endgame',
    name: 'Endgames',
    covers: 'Pawns, rooks, queens and promotion',
    themes: [
      'pawnEndgame',
      'rookEndgame',
      'queenEndgame',
      'bishopEndgame',
      'knightEndgame',
      'promotion',
      'zugzwang',
    ],
    inPlacement: 5,
  },
]

/** Which Lichess puzzles make it into the app. */
export const PUZZLE_SET = {
  maxDeviation: 90,
  minPopularity: 85,
  /** Tried in this order. If a band runs short, the number of plays is relaxed first. */
  minPlays: [500, 250, 100, 50, 20],
  perBand: 150,
  bandSize: 100,
  minRating: 400,
  maxRating: 2400,
  /** Themes a lesson practices. Each band holds back room for this many of each. */
  lessonThemes: ['hangingPiece', 'defensiveMove', 'mateIn1', 'attackingF2F7'],
  perLessonTheme: 50,
}

/** The gate: Reading, Questions, Guided lesson, Practice. */
export const GATE = {
  concepts: 5,
  /** This many misses among the first five sends you back to the whole reading. */
  missesBackToReading: 3,
  /** This many misses on one concept brings the second explanation. */
  missesForSecondWay: 3,
}

export const GUIDED = {
  /** Misses before the coach highlights the piece to move. */
  highlightAfter: 2,
  /** Misses before the coach shows the answer and saves the position for review. */
  showAnswerAfter: 3,
}

export const PRACTICE = {
  setSize: 10,
  window: 10,
  needed: 7,
  /** Puzzles sit this far below your rating in the skill, so you solve about three in four. */
  belowRating: 200,
}

/** Days until a missed puzzle comes back. Missing it again starts over. */
export const REVIEW_DAYS = [1, 3, 7, 21]

export const PLACEMENT = {
  startRating: 1000,
  startSd: 400,
  luckyGuess: 0.04,
  slip: 0.04,
  /** Result = estimate minus this many standard deviations. */
  shaveSd: 0.5,
  maxRanksAboveChesscom: 1,
  highestRank: 'rook' as RankId,
  questionsPerSkippedLesson: 2,
  retakeAfterDays: 30,
  /** Spread assumed between one skill and the overall rating, for the early skill bars. */
  skillSd: 200,
}

/** The rating after placement: a Glicko-style update with a floor on the deviation. */
export const RATING = {
  /** Smallest deviation, so a rating can always move. 60 means a step of about 20 points at most. */
  floor: 60,
  min: 100,
  max: 3000,
}

export const REFRESHER = { window: 20, below: 0.6, questions: 2, puzzles: 10 }

export const EXAM = {
  questions: 5,
  questionsNeeded: 4,
  puzzles: 10,
  puzzlesNeeded: 7,
  /** Puzzles are rated this far below the next rank's mark. */
  belowMarkMax: 250,
  belowMarkMin: 100,
  /** After a failed exam: this many of your weakest skills, this many puzzles in each. */
  retrySkills: 2,
  retryPuzzles: 10,
}

/** The ten-puzzle checkpoint at the top of a rank's earlier columns. */
export const CHECKPOINT = { puzzles: 10, needed: 7 }

export const STREAK = { freezeEvery: 7, maxFreezes: 2 }

export const BACKUP = { remindAfterDays: 14 }

/** Minutes shown on the Today card. */
export const MINUTES = {
  perReview: 0.5,
  reading: 3,
  questions: 4,
  guided: 5,
  practice: 6,
  refresher: 5,
  exam: 10,
  realGame: 10,
}

/**
 * Stockfish search depth. `replies` is for the tables that say what every other move costs:
 * thousands of positions, and only the opponent's answer is shown. Any move a lesson writes
 * about by name gets the checker's depth instead.
 */
export const DEPTH = { checker: 16, replies: 12, app: 12, playout: 12 }

/** How a played move is judged, in centipawns behind the best move. */
export const JUDGE = { accept: 200, unclear: 300 }

/**
 * Sand, Forest and white. Everything else here is a lighter or darker shade of the first two.
 * `src/styles/tokens.css` holds the same values for the stylesheets, and a test keeps them equal.
 */
export const COLORS = {
  forest: '#0F4454',
  sand: '#CAB5A7',
  white: '#FFFFFF',
  /** Forest, darker: the big cards, and text on sand. */
  card: '#0B333F',
  /** Forest, lighter: things that sit on a card. */
  raised: '#1D4F5E',
  /** A solid badge in this color means "this needs you". Use it for nothing else. */
  alert: '#FFFFFF',
  /**
   * The board. Black pieces nearly vanish on pure Forest (contrast 1.98 to 1), so the dark
   * squares are a lighter tint of it.
   */
  boardLight: '#EADFD8',
  boardDark: '#5A8897',
}

/**
 * Otto, the opponent in the Play tab. The level is on Lichess's rapid scale, because the model
 * behind the moves was fitted to Lichess games. Never call it a chess.com rating.
 */
export const OPPONENT = {
  name: 'Otto',
  /** The levels the model covers. */
  min: 700,
  max: 2100,
  /** Where the level starts when I gave no chess.com rating. */
  start: 1000,
  /**
   * The first guess from my chess.com rapid rating: 815 there is about 1290 on Lichess, and the
   * gap widens below that. A rough guide from published comparisons. My results take over from
   * the first game on.
   */
  fromChesscom: { chesscom: 815, lichess: 1290, slope: 0.75 },
  /** Points the level moves after each win or loss: big steps first, then small ones. */
  steps: [90, 80, 70, 60, 50, 40, 30, 25],
  /** How many of my last games the Play tab counts. */
  window: 10,
  /** Seconds the opponent takes, so a game feels like one against a person. */
  pause: { book: [0.6, 1.6], quick: [0.7, 1.6], normal: [1.2, 3.4] },
}

export const REAL_GAME_URL = 'https://www.chess.com/play/online'
