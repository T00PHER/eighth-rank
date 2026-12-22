/** Which picture stands for a lesson, a skill or a puzzle that comes back. */
import type { SkillId } from '../config'
import { LESSON_PICTURES, THEME_PICTURES, type View } from '../content/pictures'
import { isOpen } from './gate'
import { dueReviews } from './path'
import type { Item, State } from './progress'
import { themesOfSkill } from './sets'
import { puzzleAt } from './solve'

export const lessonView = (id: string): View => LESSON_PICTURES[id] ?? LESSON_PICTURES.p1

/** A theme of this skill that I've opened. */
export function skillView(s: State, skill: SkillId): View {
  const theme = themesOfSkill(skill).find((t) => THEME_PICTURES[t] && isOpen(s, { to: 'theme', id: t }))
  return theme ? THEME_PICTURES[theme] : LESSON_PICTURES.p2
}

function itemView(item: Item): View {
  if (item.type === 'position') return lessonView(item.lesson)
  if (item.type !== 'puzzle') return { fen: item.fen, side: item.side }
  const { fen } = puzzleAt(item)
  return { fen, side: fen.split(' ')[1] as View['side'] }
}

/** The first puzzle that's due to come back. */
export function reviewView(s: State): View | null {
  const item = s.p.sets.review?.queue?.[0] ?? dueReviews(s)[0]?.item
  return item ? itemView(item) : null
}
