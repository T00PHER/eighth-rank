/**
 * THE GATE. `isOpen` is the one function that decides whether anything opens.
 *
 * Every screen, link and button goes through it, and the router runs every address through
 * `allowed` before drawing anything. So a typed URL, a refresh, the back button or reopening the
 * app can't get past a stage. Don't add a second check anywhere else, and never add a way around
 * this one: tests drive the app through the same doors I do.
 */
import { RANKS, type RankId, type SkillId } from '../config'
import { ALL_LESSONS, CATALOG, isLesson, lessonEntry, writtenLessons } from '../content/catalog'
import { canRetake, columnDone, dueReviews, nextLesson, refresherDue } from './path'
import { peekLesson, type State } from './progress'

export const STAGES = ['reading', 'questions', 'guided', 'practice'] as const
export type Stage = (typeof STAGES)[number]

export type Door =
  | { to: 'home' | 'learn' | 'puzzles' | 'play' | 'progress' | 'about' | 'install' }
  /** The game on the board against the opponent. */
  | { to: 'game' }
  | { to: 'placement' }
  | { to: 'lesson'; id: string; stage?: Stage }
  | { to: 'theme'; id: string }
  | { to: 'weak' }
  | { to: 'review' }
  | { to: 'refresher' }
  | { to: 'checkpoint'; rank: RankId; column: number }
  | { to: 'exam'; rank: RankId }
  /** Ten puzzles in a weak skill, owed after a failed exam. */
  | { to: 'retry'; skill: SkillId }
  | { to: 'promotion' }

export function isOpen(s: State, door: Door): boolean {
  const { p } = s
  switch (door.to) {
    case 'home':
    case 'about':
    case 'install':
      return true
    case 'learn':
    case 'puzzles':
    case 'play':
    case 'progress':
      return p.placedAt !== null
    case 'game':
      return p.placedAt !== null && p.game !== null
    case 'placement':
      // First the Home Screen step, then the test. A retake opens once a month.
      return p.install === 'done' && (p.placedAt === null || p.placement !== null || canRetake(p, new Date()))
    case 'lesson': {
      if (!p.placedAt || !isLesson(door.id) || !lessonEntry(door.id).written) return false
      const l = peekLesson(p, door.id)
      const onPath = !!l.doneAt || !!l.testedOutAt || l.readingSeen.length > 0 || !!l.readingDoneAt
      if (!onPath && nextLesson(s)?.id !== door.id) return false
      switch (door.stage) {
        case undefined:
        case 'reading':
          return true
        case 'questions':
          return !!l.readingDoneAt
        case 'guided':
          return !!l.readingDoneAt && !!l.passedAt
        case 'practice':
          return !!l.readingDoneAt && !!l.passedAt && !!l.guidedDoneAt
      }
      return false
    }
    case 'theme': {
      // A theme opens only after I've passed the questions of the lesson that teaches it.
      const teacher = lessonTeaching(door.id)
      if (!teacher || !p.placedAt) return false
      const l = peekLesson(p, teacher)
      return !!l.passedAt || !!l.testedOutAt
    }
    case 'weak':
      return !!p.placedAt && openThemes(s).length > 0
    case 'review':
      return !!p.placedAt && (dueReviews(s).length > 0 || !!p.sets.review)
    case 'refresher':
      return p.refresher !== null || refresherDue(s) !== null
    case 'checkpoint':
      return (
        p.rank === door.rank &&
        door.column < RANKS.find((r) => r.id === door.rank)!.columns - 1 &&
        columnDone(p, door.rank, door.column)
      )
    case 'exam':
      // Unlocked by finishing the rank's lessons and reaching the next rank's mark. It stays
      // unlocked if the rating dips afterwards.
      return p.rank === door.rank && (!!p.examUnlocked[door.rank] || !!p.exams[door.rank])
    case 'retry':
      return (p.exams[p.rank]?.owed?.[door.skill] ?? 0) > 0
    case 'promotion':
      return p.promotion !== null
  }
}

/** The furthest stage of a lesson that's open. */
export function currentStage(s: State, id: string): Stage {
  let last: Stage = 'reading'
  for (const stage of STAGES) if (isOpen(s, { to: 'lesson', id, stage })) last = stage
  return last
}

/** Turns any address into one I may see: itself, or the nearest thing that's open. */
export function allowed(s: State, door: Door): Door {
  if (isOpen(s, door)) return door.to === 'lesson' && !door.stage ? { ...door, stage: currentStage(s, door.id) } : door
  if (door.to === 'lesson' && isOpen(s, { to: 'lesson', id: door.id })) return { ...door, stage: currentStage(s, door.id) }
  if (door.to === 'placement' && s.p.install === 'todo') return { to: 'install' }
  if (door.to === 'lesson' || door.to === 'checkpoint' || door.to === 'exam') {
    if (isOpen(s, { to: 'learn' })) return { to: 'learn' }
  }
  if (door.to === 'theme' && isOpen(s, { to: 'puzzles' })) return { to: 'puzzles' }
  if (door.to === 'game' && isOpen(s, { to: 'play' })) return { to: 'play' }
  return { to: 'home' }
}

/** The lesson behind a Puzzles-tab theme: a Lichess theme, or a drill called "drill-attacks". */
export function lessonTeaching(theme: string): string | null {
  const lesson = ALL_LESSONS.find((l) =>
    theme.startsWith('drill-')
      ? l.practice?.pattern.includes(theme.slice(6) as never)
      : l.practice?.theme === theme && l.practice.pattern.includes('puzzle'),
  )
  return lesson?.id ?? null
}

/** Every theme in the Puzzles tab, in lesson order. */
export const ALL_THEMES: { id: string; lesson: string }[] = ALL_LESSONS.flatMap((l) => {
  if (!l.practice) return []
  const out: { id: string; lesson: string }[] = []
  for (const kind of new Set(l.practice.pattern)) {
    out.push({ id: kind === 'puzzle' ? l.practice.theme! : `drill-${kind}`, lesson: l.id })
  }
  return out
})

/** The Lichess themes I've earned. */
export const openThemes = (s: State) =>
  ALL_THEMES.filter((t) => !t.id.startsWith('drill-') && isOpen(s, { to: 'theme', id: t.id })).map((t) => t.id)

/** Whether the lessons of my rank have been written yet. */
export const rankIsWritten = (rank: RankId) => writtenLessons(rank).length > 0

export const hasTopicsOnly = (rank: RankId) => !!CATALOG[rank].topics
