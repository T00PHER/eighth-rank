/** Runs of puzzles and drills: practice, theme sets, reviews, refreshers, checkpoints and exams. */
import { CHECKPOINT, EXAM, PRACTICE, REFRESHER, REVIEW_DAYS, SKILLS, type RankId, type SkillId } from '../config'
import { CATALOG, lessonEntry } from '../content/catalog'
import type { DrillKind } from '../content/types'
import { addDays, dayOf } from './dates'
import { openThemes } from './gate'
import { dueReviews, examMark, skillsByRating } from './path'
import { freshRun, type Item, type Review, type SetState, type State } from './progress'
import { ratePuzzle } from './rating'

/** What to fetch next. The puzzle store turns this into a real puzzle or drill. */
export type Need =
  | { type: 'puzzle'; themes: string[]; skill?: SkillId; range?: { from: number; to: number } }
  | { type: 'drill'; drill: DrillKind }
  | { type: 'item'; item: Item }

export const setKind = (id: string) => id.split(':')[0] as SetKind
export type SetKind = 'practice' | 'theme' | 'weak' | 'review' | 'refresher' | 'checkpoint' | 'exam' | 'retry'

export const themesOfSkill = (skill: SkillId) => SKILLS.find((k) => k.id === skill)!.themes

/** Skills I may practice now: the ones with a theme I've opened. Weakest first. */
export function practiceSkills(s: State): SkillId[] {
  const open = openThemes(s)
  return skillsByRating(s.p).filter((k) => themesOfSkill(k).some((t) => open.includes(t)))
}

export function startSet(s: State, id: string, now: Date) {
  const set: SetState = { id, startedAt: now.toISOString(), items: [], run: freshRun() }
  if (setKind(id) === 'review') set.queue = dueReviews(s, dayOf(now)).map((r) => r.item)
  s.p.sets[id] = set
  return set
}

export const results = (set: SetState) => set.items.filter((i) => i.right !== undefined).map((i) => i.right!)

/** How many of the last ten were right on the first try. */
export const lastTen = (set: SetState) => results(set).slice(-PRACTICE.window).filter(Boolean).length

export function setLength(set: SetState): number | null {
  switch (setKind(set.id)) {
    case 'practice':
      return null
    case 'review':
      return set.queue!.length
    case 'exam':
      return EXAM.puzzles
    case 'retry':
      return EXAM.retryPuzzles
    case 'checkpoint':
      return CHECKPOINT.puzzles
    case 'refresher':
      return REFRESHER.puzzles
    default:
      return PRACTICE.setSize
  }
}

/** Whether the set has met its goal. The item on the board also has to be finished. */
export function setDone(set: SetState): boolean {
  const n = results(set).length
  if (setKind(set.id) === 'practice') return n >= PRACTICE.setSize && lastTen(set) >= PRACTICE.needed
  return n >= setLength(set)!
}

export const itemOver = (set: SetState) => set.run.phase === 'solved' || set.run.phase === 'shown'

export function nextNeed(s: State, set: SetState): Need {
  const [kind, a, b] = set.id.split(':')
  const i = set.items.length
  switch (kind as SetKind) {
    case 'practice':
      return practiceNeed(a, i)
    case 'theme':
      return a.startsWith('drill-') ? { type: 'drill', drill: a.slice(6) as DrillKind } : { type: 'puzzle', themes: [a] }
    case 'review':
      return { type: 'item', item: set.queue![i] }
    case 'weak': {
      const two = practiceSkills(s).slice(0, 2)
      return skillNeed(s, two[i % two.length])
    }
    case 'refresher':
    case 'retry':
      return skillNeed(s, a as SkillId)
    case 'checkpoint': {
      const themes = CATALOG[a as RankId].columns[Number(b)].flatMap((l) => l.practice?.theme ?? [])
      return { type: 'puzzle', themes }
    }
    case 'exam': {
      const mark = examMark(a as RankId)
      return {
        type: 'puzzle',
        themes: openThemes(s),
        range: { from: mark - EXAM.belowMarkMax, to: mark - EXAM.belowMarkMin },
      }
    }
  }
}

export function practiceNeed(lesson: string, i: number): Need {
  const plan = lessonEntry(lesson).practice!
  const kind = plan.pattern[i % plan.pattern.length]
  return kind === 'puzzle' ? { type: 'puzzle', themes: [plan.theme!] } : { type: 'drill', drill: kind }
}

function skillNeed(s: State, skill: SkillId): Need {
  const open = openThemes(s)
  return { type: 'puzzle', skill, themes: themesOfSkill(skill).filter((t) => open.includes(t)) }
}

/** Puts the next item on the board. */
export function serve(set: SetState, item: Item) {
  set.items.push({ item })
  set.run = freshRun()
}

/** The theme a set is remembered by, so one set can be compared with the last. */
export function themeOfSet(set: SetState): string | undefined {
  const [kind, a] = set.id.split(':')
  if (kind === 'theme') return a
  if (kind !== 'practice') return undefined
  const { practice } = lessonEntry(a)
  const kinds = new Set(practice!.pattern)
  if (kinds.size > 1) return undefined
  return kinds.has('puzzle') ? practice!.theme : `drill-${practice!.pattern[0]}`
}

/** Saves my first try at the item on the board. Later tries change nothing. */
export function recordFirstTry(s: State, set: SetState, right: boolean, now: Date) {
  const entry = set.items[set.items.length - 1]
  if (!entry || entry.right !== undefined) return
  entry.right = right
  const { item } = entry
  const review = setKind(set.id) === 'review'
  s.attempts.push({
    at: now.toISOString(),
    day: dayOf(now),
    kind: item.type,
    ref: item.id,
    right,
    where: review ? 'review' : set.id,
    ...(item.type === 'puzzle' ? { theme: item.theme, skill: item.skill, rating: item.rating } : {}),
    ...(item.type === 'drill' ? { theme: `drill-${item.drill}` } : {}),
  })
  // Only a first try at a Lichess puzzle changes a rating. Drills and reviews don't.
  if (item.type === 'puzzle' && !review) ratePuzzle(s.p, item.skill, item.rating, right, now)
  if (review) reviewed(s, item, right, dayOf(now))
  else if (!right) schedule(s, item, dayOf(now))
}

/** A miss comes back after 1, 3, 7 and 21 days. */
export function schedule(s: State, item: Item, today: string) {
  s.p.reviews = s.p.reviews.filter((r) => r.item.id !== item.id)
  s.p.reviews.push({ item, step: 0, due: addDays(today, REVIEW_DAYS[0]) })
}

function reviewed(s: State, item: Item, right: boolean, today: string) {
  const r = s.p.reviews.find((x) => x.item.id === item.id)
  if (!r) return
  if (!right) {
    // Missing it again restarts the count.
    r.step = 0
    r.due = addDays(today, REVIEW_DAYS[0])
    return
  }
  const next: Review = { ...r, step: r.step + 1, due: addDays(today, REVIEW_DAYS[r.step + 1] ?? 0) }
  s.p.reviews = s.p.reviews.flatMap((x) => (x !== r ? [x] : next.step < REVIEW_DAYS.length ? [next] : []))
}

/** Everything I've tried, so practice keeps serving new puzzles. */
export const triedIds = (s: State) => new Set(s.attempts.map((a) => a.ref))
