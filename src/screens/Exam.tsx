/** The promotion exam. */
import { EXAM, type RankId, type SkillId } from '../config'
import { loadLesson } from '../content/load'
import { useAsync } from '../components/hooks'
import { TopBar } from '../components/Play'
import { Badge } from '../components/Piece'
import { QuestionView } from '../components/QuestionView'
import { SetPlayer } from '../components/SetPlayer'
import { Wait } from '../components/Wait'
import { answerExam, continueExam, examLessons, examQuestion, examScore, finishExam, startExam } from '../lib/exam'
import { examMark, nextRank, rankInfo, skillName } from '../lib/path'
import type { ExamState } from '../lib/progress'
import { findQuestion } from '../lib/questions'
import { change, getState, useApp } from '../lib/store'
import { go } from '../router'
import { Page } from './Page'

const home = () => go({ to: 'home' })

export function ExamScreen({ rank }: { rank: RankId }) {
  const s = useApp()
  const e = s.p.exams[rank]
  const next = nextRank(rank)!
  const lessons = useAsync(rank, () => Promise.all(examLessons(rank).map(loadLesson)))
  if (!e) {
    const mark = examMark(rank)
    return (
      <Page
        title={`From ${rankInfo(rank).name} to ${next.name}`}
        onClose={home}
        action={{
          label: 'Start the exam',
          disabled: !lessons.value,
          press: () => change((x, now) => startExam(x, rank, lessons.value!.map((l) => l.lesson), now)),
        }}
      >
        <div className="exam-pair">
          <Badge rank={rank} size={92} />
          <Badge rank={next.id} size={92} dim />
        </div>
        <ul className="plain">
          <li>
            <b>{EXAM.questions} questions</b> from the {rankInfo(rank).name} lessons. You need {EXAM.questionsNeeded}.
          </li>
          <li>
            <b>{EXAM.puzzles} puzzles</b> rated {mark - EXAM.belowMarkMax} to {mark - EXAM.belowMarkMin}. You need {EXAM.puzzlesNeeded}.
          </li>
          <li>One try at each. No clock, and you can stop and come back.</li>
        </ul>
        {lessons.error && <p>{lessons.error.message}</p>}
      </Page>
    )
  }
  if (e.phase === 'puzzles')
    return (
      <SetPlayer
        id={`exam:${rank}`}
        title="Promotion exam"
        oneTry
        finishLabel="See the result"
        onFinish={() => {
          change((x, now) => finishExam(x, rank, now))
          if (getState().p.exams[rank]?.passed) go({ to: 'promotion' })
        }}
      />
    )
  if (e.phase === 'result') return <ExamResult e={e} rank={rank} />
  return <ExamQuestions e={e} rank={rank} />
}

function ExamQuestions({ e, rank }: { e: ExamState; rank: RankId }) {
  const at = examQuestion(e)
  const loaded = useAsync(at?.lesson ?? null, () => loadLesson(at!.lesson))
  const n = e.questions.indexOf(at!) + 1
  const top = <TopBar title="Promotion exam" onClose={home} count={`${n}/${EXAM.questions}`} />
  const found = at && loaded.value && findQuestion(loaded.value.lesson, at.question)
  if (!at || !loaded.value || !found) return <Wait top={top} text={loaded.error?.message ?? 'Opening the question'} />
  return (
    <QuestionView
      key={at.question}
      top={top}
      q={found.question}
      options={at.options}
      draft={e.draft}
      answer={e.answer}
      replies={loaded.value.replies}
      next={{
        label: n === EXAM.questions ? 'On to the puzzles' : 'Next question',
        press: () => change((x, now) => continueExam(x, rank, now)),
      }}
      onDraft={(d) => change((x) => (x.p.exams[rank]!.draft = d))}
      onAnswer={(a) => change((x) => answerExam(x.p.exams[rank]!, loaded.value!.lesson, a))}
    />
  )
}

function ExamResult({ e, rank }: { e: ExamState; rank: RankId }) {
  const s = useApp()
  const score = examScore(s, rank)
  const weak = Object.keys(e.owed ?? {}) as SkillId[]
  const skill = weak.find((k) => (e.owed![k] ?? 0) > 0)
  return (
    <Page
      title="Not this time"
      onClose={home}
      action={{ label: skill ? `Practice ${skillName(skill).toLowerCase()}` : 'Go home', press: () => go(skill ? { to: 'retry', skill } : { to: 'home' }) }}
    >
      <dl className="exam-score">
        <div>
          <dt>Questions</dt>
          <dd className="num">
            {score.questions}/{EXAM.questions}
          </dd>
          <dd>need {EXAM.questionsNeeded}</dd>
        </div>
        <div>
          <dt>Puzzles</dt>
          <dd className="num">
            {score.puzzles}/{EXAM.puzzles}
          </dd>
          <dd>need {EXAM.puzzlesNeeded}</dd>
        </div>
      </dl>
      <p>
        Your two weakest skills are {weak.map((k) => skillName(k).toLowerCase()).join(' and ')}. Solve {EXAM.retryPuzzles} puzzles in each, then take the exam again
        with new questions.
      </p>
    </Page>
  )
}

