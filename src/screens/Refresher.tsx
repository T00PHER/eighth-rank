/** A refresher: the one-minute version of a reading, two questions I haven't seen, and ten puzzles. */
import { useEffect } from 'react'
import { REFRESHER } from '../config'
import { lessonEntry } from '../content/catalog'
import { loadLesson, type Loaded } from '../content/load'
import { showDone } from '../components/Done'
import { useAsync } from '../components/hooks'
import { TopBar } from '../components/Play'
import { QuestionView } from '../components/QuestionView'
import { SetPlayer } from '../components/SetPlayer'
import { Wait } from '../components/Wait'
import { refresherDue, skillName, triesIn } from '../lib/path'
import { answerRefresher, continueRefresher, startRefresher } from '../lib/refresher'
import { findQuestion } from '../lib/questions'
import { change, getState, useApp } from '../lib/store'
import { go } from '../router'
import { Blocks } from './Reading'
import { Page } from './Page'
import { closeSet } from './Sets'

const home = () => go({ to: 'home' })

export function RefresherScreen() {
  const s = useApp()
  const r = s.p.refresher
  const due = r ? null : refresherDue(s)
  const id = r?.lesson ?? due?.lesson ?? null
  const loaded = useAsync(id, () => loadLesson(id!))
  useEffect(() => {
    if (!r && loaded.value) change((x) => startRefresher(x, loaded.value!.lesson))
  }, [!r, loaded.value])
  const title = id ? `Refresher: ${lessonEntry(id).title}` : 'Refresher'
  if (!r || !loaded.value) return <Wait top={<TopBar title={title} onClose={home} />} text={loaded.error?.message ?? 'Opening the refresher'} />

  if (r.phase === 'reading')
    return (
      <Page
        className="paper"
        title={lessonEntry(r.lesson).title}
        onClose={home}
        action={{ label: 'Answer two questions', press: () => change((x) => void (x.p.refresher!.phase = 'questions')) }}
      >
        <p className="page-lesson">
          The one-minute version. You solved under {REFRESHER.below * 100}% of your last {REFRESHER.window} puzzles in {skillName(r.skill).toLowerCase()}.
        </p>
        <Blocks blocks={loaded.value.lesson.short} />
      </Page>
    )
  if (r.phase === 'questions') return <RefresherQuestions {...loaded.value} title={title} />
  return (
    <SetPlayer
      id={`refresher:${r.skill}`}
      title={title}
      finishLabel="Finish the refresher"
      onFinish={(set) => {
        const score = closeSet(set, 'refresher', title, 'refresher', (x) => {
          x.p.refreshedAt[r.skill] = triesIn(x, r.skill).length
          x.p.refresher = null
        })
        showDone({ title: 'Refresher done', score, text: `${skillName(r.skill)} is at ${Math.round(getState().p.ratings.skills[r.skill].r)}.` })
      }}
    />
  )
}

function RefresherQuestions({ lesson, replies, title }: Loaded & { title: string }) {
  const r = useApp().p.refresher!
  const at = r.answer ? [...r.questions].reverse().find((q) => q.right !== undefined)! : r.questions.find((q) => q.right === undefined)
  const n = at ? r.questions.indexOf(at) + 1 : r.questions.length
  const top = <TopBar title={title} onClose={home} count={`${n}/${r.questions.length}`} />
  const found = at && findQuestion(lesson, at.question)
  if (!at || !found) return <Wait top={top} text="Opening the question" />
  const para = lesson.reading.find((b) => b.id === found.concept.para)
  return (
    <QuestionView
      key={at.question}
      top={top}
      q={found.question}
      options={at.options}
      draft={r.draft}
      answer={r.answer}
      replies={replies}
      paragraph={para && (para.kind === 'board' ? para.caption : para.text)}
      next={{ label: n === r.questions.length ? 'On to the puzzles' : 'Next question', press: () => change(continueRefresher) }}
      onDraft={(d) => change((x) => (x.p.refresher!.draft = d))}
      onAnswer={(a) => change((x) => answerRefresher(x, lesson, a))}
    />
  )
}
