/** Where I am on the climb, and what comes next. */
import { KING_US_CHESS_RATING, PLACEMENT, RANKS, REFRESHER, SKILLS, type RankId, type SkillId } from '../config'
import { CATALOG, lessonEntry, lessonsOf, writtenLessons } from '../content/catalog'
import type { LessonEntry } from '../content/types'
import { dayOf, daysBetween } from './dates'
import { peekLesson, type Progress, type State } from './progress'

export const rankIndex = (id: RankId) => RANKS.findIndex((r) => r.id === id)
export const rankInfo = (id: RankId) => RANKS[rankIndex(id)]
export const nextRank = (id: RankId) => RANKS[rankIndex(id) + 1] ?? null

/** The rating the promotion exam needs: the bottom of the next rank. */
export const examMark = (id: RankId) => nextRank(id)?.min ?? Infinity

/** The rank a rating in the app suggests. King is never earned this way. */
export function rankForRating(rating: number): RankId {
  let best: RankId = 'pawn'
  for (const r of RANKS) if (r.id !== 'king' && rating >= r.min) best = r.id
  return best
}

export function rankForChesscom(rating: number): RankId {
  let best: RankId = 'pawn'
  for (const r of RANKS) if (r.id !== 'king' && rating >= r.chesscomMin) best = r.id
  return best
}

/** Finished, or skipped by answering its check questions after the placement test. */
export const isBehindMe = (p: Progress, id: string) => {
  const l = peekLesson(p, id)
  return !!l.doneAt || !!l.testedOutAt
}

export function columnDone(p: Progress, rank: RankId, column: number) {
  const lessons = CATALOG[rank].columns[column] ?? []
  return lessons.length > 0 && lessons.every((l) => isBehindMe(p, l.id))
}

export function rankLessonsDone(p: Progress, rank: RankId) {
  // King needs a real rating, so Queen's lessons never open an exam.
  if (rank === 'king' || rank === 'queen') return false
  const { columns } = CATALOG[rank]
  return columns.every((_, i) => columnDone(p, rank, i) && (i === columns.length - 1 || !!p.checkpoints[`${rank}-${i}`]))
}

/** Skills from weakest to strongest. */
export const skillsByRating = (p: Progress): SkillId[] =>
  SKILLS.map((s) => s.id).sort((a, b) => p.ratings.skills[a].r - p.ratings.skills[b].r)

export const skillName = (id: SkillId) => SKILLS.find((s) => s.id === id)!.name

const started = (p: Progress, id: string) => {
  const l = peekLesson(p, id)
  return !l.doneAt && (l.readingSeen.length > 0 || !!l.readingDoneAt)
}

export type Next = { id: string; why: string }

/** Lessons 1 to 3 in order at Pawn, then whichever lesson covers my weakest skill. */
function pick(p: Progress, left: LessonEntry[]): Next | null {
  if (!left.length) return null
  const opener = left.find((l) => ['p1', 'p2', 'p3'].includes(l.id))
  if (opener)
    return {
      id: opener.id,
      why: 'Lessons 1 to 3 come first, in order: they stop you from giving pieces away.',
    }
  for (const main of [true, false])
    for (const skill of skillsByRating(p)) {
      const lesson = left.find((l) => (main ? l.skills[0] === skill : l.skills.includes(skill)))
      if (lesson)
        return {
          id: lesson.id,
          why: `${skillName(skill)} is your lowest rating that a lesson here covers (${Math.round(p.ratings.skills[skill].r)}).`,
        }
    }
  return { id: left[0].id, why: 'It comes next on your path.' }
}

export function nextLesson(s: State): Next | null {
  const { p } = s
  const underway = writtenLessons().find((l) => started(p, l.id))
  if (underway) return { id: underway.id, why: "You’ve already started it." }

  const missed = p.firstUp.find((id) => lessonEntry(id).written && !isBehindMe(p, id))
  if (missed) return { id: missed, why: 'You missed a question on it after the placement test, so it comes first.' }

  const { columns } = CATALOG[p.rank]
  for (let i = 0; i < columns.length; i++) {
    const left = columns[i].filter((l) => l.written && !isBehindMe(p, l.id))
    const found = pick(p, left)
    if (found) return found
    // The next column waits for this one's checkpoint.
    if (!columnDone(p, p.rank, i) || (i < columns.length - 1 && !p.checkpoints[`${p.rank}-${i}`])) break
  }

  // My rank isn't written yet: the earlier lessons fill the gap.
  if (!writtenLessons(p.rank).length) {
    const left = writtenLessons().filter((l) => !peekLesson(p, l.id).doneAt)
    const found = pick(p, left)
    if (found) return { id: found.id, why: `The ${rankInfo(p.rank).name} lessons aren’t written yet, so this fills the gap.` }
  }
  return null
}

/** The first column with something left in it, or the last one. */
export function currentColumn(p: Progress) {
  const { columns } = CATALOG[p.rank]
  for (let i = 0; i < columns.length; i++) {
    const last = i === columns.length - 1
    if (!columnDone(p, p.rank, i) || (!last && !p.checkpoints[`${p.rank}-${i}`])) return i
  }
  return Math.max(0, columns.length - 1)
}

export type Square = {
  row: number
  lesson?: LessonEntry
  topic?: string
  /** done: finished. here: my piece stands on it. ahead: still to come. */
  state: 'done' | 'here' | 'ahead'
  top?: 'exam' | 'checkpoint' | 'king'
}

/**
 * A column as I climb it. Lessons I've finished sit at the bottom in the order I finished them,
 * the next one is where my piece stands, and the rest follow.
 */
export function columnSquares(s: State, rank: RankId, column: number): Square[] {
  const { p } = s
  const plan = CATALOG[rank]
  const info = rankInfo(rank)
  const mine = rank === p.rank && column === currentColumn(p)
  const past = rankIndex(rank) < rankIndex(p.rank)
  const lessons = plan.columns[column] ?? []
  const behind = lessons
    .filter((l) => isBehindMe(p, l.id))
    .sort((a, b) => {
      const at = (l: LessonEntry) => peekLesson(p, l.id).doneAt ?? peekLesson(p, l.id).testedOutAt ?? ''
      return at(a).localeCompare(at(b))
    })
  const next = mine ? nextLesson(s)?.id : undefined
  const rest = lessons.filter((l) => !behind.includes(l)).sort((a, b) => Number(b.id === next) - Number(a.id === next))
  const ordered = [...behind, ...rest]
  const here = mine ? behind.length : -1
  const squares: Square[] = []
  for (let row = 0; row < 7; row++) {
    squares.push({
      row,
      lesson: ordered[row],
      topic: !ordered[row] && plan.topics ? plan.topics[column * 7 + row] : undefined,
      state: row === here ? 'here' : row < behind.length || past ? 'done' : 'ahead',
    })
  }
  const lastColumn = column === info.columns - 1
  squares.push({
    row: 7,
    top: lastColumn ? (rank === 'queen' ? 'king' : 'exam') : 'checkpoint',
    state: here === 7 ? 'here' : past || p.checkpoints[`${rank}-${column}`] ? 'done' : 'ahead',
  })
  return squares
}

/** Unlocks the promotion exam the moment it's earned. Runs after every saved change. */
export function unlockExam(p: Progress, now: Date) {
  if (!p.examUnlocked[p.rank] && rankLessonsDone(p, p.rank) && p.ratings.overall.r >= examMark(p.rank))
    p.examUnlocked[p.rank] = now.toISOString()
}

/** The placement test can be retaken once a month. */
export const canRetake = (p: Progress, now: Date) =>
  !!p.placedAt && daysBetween(dayOf(new Date(p.placedAt)), dayOf(now)) >= PLACEMENT.retakeAfterDays

export const lessonsDone = (p: Progress) => Object.values(p.lessons).filter((l) => l.doneAt).length

export const dueReviews = (s: State, day = dayOf(new Date())) => s.p.reviews.filter((r) => r.due <= day)

/** Rated first tries in one skill, oldest first. The placement test aims at half right, so it's left out. */
export const triesIn = (s: State, skill: SkillId) =>
  s.attempts.filter((a) => a.kind === 'puzzle' && a.skill === skill && a.where !== 'placement' && a.where !== 'review')

/** A refresher is due when I've solved under 60% of my last 20 puzzles in a skill. */
export function refresherDue(s: State): { skill: SkillId; lesson: string; right: number; of: number } | null {
  const { p } = s
  for (const skill of skillsByRating(p)) {
    const tries = triesIn(s, skill).slice(p.refreshedAt[skill] ?? 0)
    if (tries.length < REFRESHER.window) continue
    const right = tries.slice(-REFRESHER.window).filter((a) => a.right).length
    if (right / REFRESHER.window >= REFRESHER.below) continue
    const covers = writtenLessons()
      .filter((l) => l.skills.includes(skill) && peekLesson(p, l.id).passedAt)
      .sort(
        (a, b) =>
          Number(b.skills[0] === skill) - Number(a.skills[0] === skill) ||
          peekLesson(p, b.id).passedAt!.localeCompare(peekLesson(p, a.id).passedAt!),
      )
    if (covers[0]) return { skill, lesson: covers[0].id, right, of: REFRESHER.window }
  }
  return null
}

/** Enters a real US Chess rating. 2200 makes me King, and nothing else does. */
export function enterUsChess(s: State, rating: number | null) {
  s.p.usChess = rating
  if (rating !== null && rating >= KING_US_CHESS_RATING && s.p.rank !== 'king') {
    s.p.rank = 'king'
    s.p.promotion = 'king'
  }
}

/** Raises my rank. It never goes down. */
export function raiseRank(p: Progress, to: RankId) {
  if (rankIndex(to) > rankIndex(p.rank)) p.rank = to
}

export const lessonNumber = (id: string) => {
  const { rank } = lessonEntry(id)
  return lessonsOf(rank).findIndex((l) => l.id === id) + 1
}
