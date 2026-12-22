/** What to do next, and the 15 to 20 minutes on the Today card. */
import { MINUTES } from '../config'
import { lessonEntry } from '../content/catalog'
import { dayOf } from './dates'
import { owedSkill } from './exam'
import { currentStage, isOpen, STAGES, type Door, type Stage } from './gate'
import { columnDone, currentColumn, dueReviews, nextLesson, rankInfo, refresherDue, skillName } from './path'
import { peekLesson, type State, type Today } from './progress'

export type NextUp = { label: string; door: Door; what: string }

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

const stageLabel: Record<Stage, [first: string, again: string]> = {
  reading: ['Start reading', 'Keep reading'],
  questions: ['Answer the questions', 'Back to the questions'],
  guided: ['Start the lesson', 'Back to the lesson'],
  practice: ['Start practice', 'Back to practice'],
}

/** The one thing the big button says. */
export function nextUp(s: State, now = new Date()): NextUp {
  const { p } = s
  if (p.install === 'todo') return { label: 'Set up the app', door: { to: 'install' }, what: 'First step' }
  if (!p.placedAt || p.placement) {
    const pl = p.placement
    const label = !pl || pl.phase === 'rating' || pl.phase === 'intro' ? 'Start the placement test' : pl.phase === 'result' ? 'See my result' : 'Continue the test'
    return { label, door: { to: 'placement' }, what: 'Placement test' }
  }
  if (p.promotion) return { label: 'See my promotion', door: { to: 'promotion' }, what: 'Promotion' }
  const due = p.sets.review ? p.sets.review.queue!.length - p.sets.review.items.filter((i) => i.right !== undefined).length : dueReviews(s, dayOf(now)).length
  if (p.sets.review || due > 0) return { label: due > 0 ? `Review ${plural(due, 'puzzle')}` : 'Finish the review', door: { to: 'review' }, what: 'Review' }
  const owed = owedSkill(s, p.rank)
  if (owed)
    return {
      label: `Practice ${skillName(owed).toLowerCase()}`,
      door: { to: 'retry', skill: owed },
      what: 'Before the next exam',
    }
  if (isOpen(s, { to: 'exam', rank: p.rank }))
    return {
      label: p.exams[p.rank] ? 'Back to the exam' : 'Take the promotion exam',
      door: { to: 'exam', rank: p.rank },
      what: 'Promotion exam',
    }
  if (p.refresher || refresherDue(s)) return { label: p.refresher ? 'Back to the refresher' : 'Start the refresher', door: { to: 'refresher' }, what: 'Refresher' }
  const column = currentColumn(p)
  if (isOpen(s, { to: 'checkpoint', rank: p.rank, column }) && !p.checkpoints[`${p.rank}-${column}`] && columnDone(p, p.rank, column))
    return { label: 'Take the checkpoint', door: { to: 'checkpoint', rank: p.rank, column }, what: 'Checkpoint' }
  const next = nextLesson(s)
  if (next) {
    const stage = currentStage(s, next.id)
    return { label: stageLabel[stage][stageStarted(s, next.id, stage) ? 1 : 0], door: { to: 'lesson', id: next.id, stage }, what: lessonEntry(next.id).title }
  }
  return { label: p.sets.weak ? 'Back to the puzzles' : 'Solve 10 puzzles', door: { to: 'weak' }, what: 'Weakest skills' }
}

export function stageStarted(s: State, id: string, stage: Stage): boolean {
  const l = peekLesson(s.p, id)
  switch (stage) {
    case 'reading':
      return l.readingSeen.length > 0
    case 'questions':
      return !!l.gate && l.gate.order.length > 0
    case 'guided':
      return !!l.guided
    case 'practice':
      return !!s.p.sets[`practice:${id}`]
  }
}

export const stageId = (lesson: string, stage: Stage) => `${lesson}:${stage}`

/** Plans the day once, the first time I open the app on it, so ticks stay ticked. */
export function planToday(s: State, now: Date): Today {
  const day = dayOf(now)
  const plan: Today['plan'] = []
  const due = dueReviews(s, day).length
  if (due) plan.push({ id: 'review', kind: 'review', minutes: Math.max(1, Math.round(due * MINUTES.perReview)) })
  const total = () => plan.reduce((n, t) => n + t.minutes, 0) + MINUTES.realGame
  if (isOpen(s, { to: 'exam', rank: s.p.rank }) && !owedSkill(s, s.p.rank)) plan.push({ id: `exam:${s.p.rank}`, kind: 'exam', minutes: MINUTES.exam })
  else {
    if (refresherDue(s) || s.p.refresher) plan.push({ id: 'refresher', kind: 'refresher', minutes: MINUTES.refresher })
    const next = nextLesson(s)
    if (next) {
      const from = STAGES.indexOf(currentStage(s, next.id))
      for (const stage of STAGES.slice(from)) {
        if (total() >= 15 && plan.some((t) => t.kind === 'stage')) break
        plan.push({ id: stageId(next.id, stage), kind: 'stage', minutes: MINUTES[stage] })
      }
    } else plan.push({ id: 'weak', kind: 'weak', minutes: MINUTES.practice })
  }
  plan.push({ id: 'game', kind: 'game', minutes: MINUTES.realGame })
  return { day, plan, done: [] }
}

/** Where a line on the Today card leads. */
export function todayDoor(s: State, t: Today['plan'][number]): Door {
  if (t.kind === 'stage') {
    const [id, stage] = t.id.split(':')
    return { to: 'lesson', id, stage: stage as Stage }
  }
  if (t.kind === 'review') return { to: 'review' }
  if (t.kind === 'refresher') return { to: 'refresher' }
  if (t.kind === 'exam') return { to: 'exam', rank: s.p.rank }
  return { to: 'weak' }
}

export function todayText(t: Today['plan'][number], s: State): string {
  if (t.kind === 'stage') {
    const [id, stage] = t.id.split(':')
    const { title } = lessonEntry(id)
    return { reading: `Read “${title}”`, questions: 'Answer its five questions', guided: 'Play the guided lesson', practice: 'Practice it' }[stage as Stage]
  }
  if (t.kind === 'review') return 'Review missed puzzles'
  if (t.kind === 'refresher') return 'Refresh a shaky skill'
  if (t.kind === 'exam') return `Take the ${rankInfo(s.p.rank).name} promotion exam`
  if (t.kind === 'weak') return 'Ten puzzles in your weakest skills'
  return 'Play a real game, 10 minutes or longer'
}
