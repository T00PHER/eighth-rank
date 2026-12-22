/** Every set that isn't a lesson's own practice: reviews, themes, weak skills, checkpoints and retries. */
import { CHECKPOINT, type RankId, type SkillId } from '../config'
import { DRILL_NAMES, THEME_NAMES } from '../content/catalog'
import { showDone, type DoneInfo } from '../components/Done'
import { SetPlayer } from '../components/SetPlayer'
import { owedSkill, paidSkill } from '../lib/exam'
import { finishStage } from '../lib/finish'
import { columnSquares, rankInfo, skillName } from '../lib/path'
import type { Session, SetState, State } from '../lib/progress'
import { results, themeOfSet } from '../lib/sets'
import { change, getState } from '../lib/store'

/** Closes a set: one line in the session list, a day on the streak, and the set is gone. */
export function closeSet(set: SetState, kind: Session['kind'], title: string, done: string, extra?: (s: State) => void): { right: number; total: number } {
  const scored = results(set)
  const right = scored.filter(Boolean).length
  change((x, now) => {
    delete x.p.sets[set.id]
    if (scored.length) finishStage(x, { id: done, kind, title, right, total: scored.length, theme: themeOfSet(set) }, now)
    extra?.(x)
  })
  return { right, total: scored.length }
}

export function ReviewScreen() {
  return (
    <SetPlayer
      id="review"
      title="Review"
      finishLabel="Finish the review"
      onFinish={(set) => {
        const score = closeSet(set, 'review', 'Review', 'review')
        showDone({
          title: 'Review done',
          score,
          text: score.right === score.total ? 'Each one now waits longer before it comes back.' : 'The ones you missed come back tomorrow. The rest wait longer.',
        })
      }}
    />
  )
}

export function ThemeScreen({ id }: { id: string }) {
  const drill = id.startsWith('drill-')
  const { name } = drill ? DRILL_NAMES[id.slice(6)] : THEME_NAMES[id]
  return (
    <SetPlayer
      id={`theme:${id}`}
      title={name}
      themed
      onFinish={(set) => {
        const score = closeSet(set, 'theme', name, `theme:${id}`)
        showDone({ title: name, score, compare: true })
      }}
    />
  )
}

export function WeakScreen() {
  return (
    <SetPlayer
      id="weak"
      title="Weakest skills"
      onFinish={(set) => {
        const before = getState().p.ratings.overall.r
        const score = closeSet(set, 'weak', 'Weakest skills', 'weak')
        showDone({ title: 'Ten puzzles done', score, text: `Your rating is ${Math.round(before)}.` })
      }}
    />
  )
}

export function RetryScreen({ skill }: { skill: SkillId }) {
  return (
    <SetPlayer
      id={`retry:${skill}`}
      title={skillName(skill)}
      onFinish={(set) => {
        const { rank } = getState().p
        const score = closeSet(set, 'weak', `${skillName(skill)}, before the exam`, `retry:${skill}`, (x) => paidSkill(x, rank, skill))
        const left = owedSkill(getState(), rank)
        showDone({
          title: `${skillName(skill)} practiced`,
          score,
          text: left ? `Ten more in ${skillName(left).toLowerCase()}, then the exam opens again.` : 'The exam is open again, with new questions and new puzzles.',
        })
      }}
    />
  )
}

export function CheckpointScreen({ rank, column }: { rank: RankId; column: number }) {
  return (
    <SetPlayer
      id={`checkpoint:${rank}:${column}`}
      title={`${rankInfo(rank).name} checkpoint`}
      onFinish={(set) => {
        const row = columnSquares(getState(), rank, column).find((q) => q.state === 'here')?.row ?? 7
        const passed = results(set).filter(Boolean).length >= CHECKPOINT.needed
        const score = closeSet(set, 'checkpoint', `${rankInfo(rank).name} checkpoint`, `checkpoint:${rank}:${column}`, (x) => {
          if (passed) x.p.checkpoints[`${rank}-${column}`] ??= new Date().toISOString()
        })
        const info: DoneInfo = passed
          ? { title: 'Checkpoint passed', text: 'The next column is open.', climb: { rank, column, fromRow: row } }
          : { title: 'Not yet', text: `You need ${CHECKPOINT.needed} of ${CHECKPOINT.puzzles}. The next try has new puzzles.` }
        showDone({ ...info, score })
      }}
    />
  )
}
