/** A lesson's four stages. The router has already asked the gate which one I may see. */
import { useEffect } from 'react'
import { PRACTICE } from '../config'
import { lessonEntry } from '../content/catalog'
import { loadLesson, type Loaded } from '../content/load'
import { Board } from '../components/Board'
import { showDone } from '../components/Done'
import { useAsync } from '../components/hooks'
import { Coach, Play, Rich, TopBar, type Action } from '../components/Play'
import { PlayoutPlayer, PositionPlayer, type Runner } from '../components/players'
import { QuestionView } from '../components/QuestionView'
import { SetPlayer } from '../components/SetPlayer'
import { Wait } from '../components/Wait'
import { dayOf } from '../lib/dates'
import { finishStage } from '../lib/finish'
import type { Stage } from '../lib/gate'
import { columnSquares, currentColumn } from '../lib/path'
import { freshRun, lessonOf, peekLesson } from '../lib/progress'
import { answerQuestion, continueQuestions, findQuestion, goesBackToReading, needsNewSet, startQuestions } from '../lib/questions'
import { results, schedule } from '../lib/sets'
import { change, getState, useApp } from '../lib/store'
import { stageId } from '../lib/today'
import { go } from '../router'
import { Reading } from './Reading'

const home = () => go({ to: 'home' })

export function LessonScreen({ id, stage }: { id: string; stage: Stage }) {
  const loaded = useAsync(id, () => loadLesson(id))
  const { title } = lessonEntry(id)
  if (stage === 'practice') return <Practice id={id} title={title} />
  const top = <TopBar title={title} stage={stage} onClose={home} />
  if (!loaded.value) {
    if (stage === 'reading') return <div className="reading" />
    return <Wait top={top} text={loaded.error?.message ?? 'Opening the lesson'} action={loaded.error && { label: 'Try again', press: () => location.reload() }} />
  }
  if (stage === 'reading') return <Reading lesson={loaded.value.lesson} title={title} />
  if (stage === 'questions') return <Questions {...loaded.value} title={title} />
  return <GuidedLesson {...loaded.value} title={title} />
}

function Questions({ lesson, replies, title }: Loaded & { title: string }) {
  const s = useApp()
  const l = peekLesson(s.p, lesson.id)
  const fresh = needsNewSet(l, lesson)
  useEffect(() => {
    if (fresh) change((x) => startQuestions(lessonOf(x.p, lesson.id), lesson))
  }, [fresh, lesson])

  const g = l.gate
  const passed = g?.passed.length ?? 0
  const top = (
    <TopBar title={title} stage="questions" onClose={home} count={`${passed}/${lesson.concepts.length}`} />
  )
  const found = g && findQuestion(lesson, g.question)
  if (fresh || !g || !found) return <Wait top={top} text="Drawing your questions" />
  const { concept, question } = found

  const onward = () => {
    const to = change((x) => continueQuestions(lessonOf(x.p, lesson.id), lesson))
    if (to === 'reading') go({ to: 'lesson', id: lesson.id, stage: 'reading' })
    if (to === 'passed')
      showDone({
        title: 'Questions passed',
        text: 'All five ideas are in place, so the guided lesson is open. You play, and the coach answers move by move.',
      })
  }

  if (g.phase === 'second') {
    const way = concept.secondWay
    return (
      <Play
        top={top}
        board={<Board fen={way.fen} side={way.side} arrows={way.arrows} marks={Object.fromEntries((way.marks ?? []).map((m) => [m, 'ring' as const]))} />}
        action={{ label: 'Ask me again', press: onward }}
      >
        <Coach head={`Another way to see it: ${concept.name.toLowerCase()}`}>
          <Rich text={way.text} />
        </Coach>
      </Play>
    )
  }

  const para = lesson.reading.find((b) => b.id === concept.para)
  const next: Action = {
    press: onward,
    label: l.passedAt
      ? 'Finish the questions'
      : g.phase === 'right'
        ? 'Next question'
        : goesBackToReading(g)
          ? 'Back to the reading'
          : 'Try a different question',
  }
  return (
    <QuestionView
      top={top}
      q={question}
      options={g.options}
      draft={g.draft}
      answer={g.phase === 'ask' ? undefined : g.answer}
      replies={replies}
      paragraph={para && (para.kind === 'board' ? para.caption : para.text)}
      next={next}
      onDraft={(d) => change((x) => (lessonOf(x.p, lesson.id).gate!.draft = d))}
      onAnswer={(a) =>
        change((x, now) => {
          const mine = lessonOf(x.p, lesson.id)
          const before = !!mine.passedAt
          answerQuestion(mine, lesson, a, now)
          // Passing counts from the last right answer, even if I close the app on it.
          if (!before && mine.passedAt)
            finishStage(
              x,
              {
                id: stageId(lesson.id, 'questions'),
                kind: 'questions',
                title: `${title}: questions`,
                right: lesson.concepts.length - mine.gate!.firstMisses,
                total: lesson.concepts.length,
              },
              now,
            )
        })
      }
    />
  )
}

function GuidedLesson({ lesson, replies, title }: Loaded & { title: string }) {
  const s = useApp()
  const l = peekLesson(s.p, lesson.id)
  const items = [...lesson.guided, ...(lesson.playouts ?? [])]
  const g = l.guided ?? { at: 0, run: freshRun(), results: [] }
  const at = Math.min(g.at, items.length - 1)
  const item = items[at]
  const last = at === items.length - 1
  const top = <TopBar title={title} stage="guided" onClose={home} count={`${at + 1}/${items.length}`} />

  const onward = () => {
    change((x, now) => {
      const mine = lessonOf(x.p, lesson.id)
      const live = mine.guided!
      if (!last) {
        live.at = at + 1
        live.run = freshRun()
        return
      }
      const again = !!mine.guidedDoneAt
      mine.guidedDoneAt ??= now.toISOString()
      mine.guided = undefined
      if (again) return
      finishStage(
        x,
        {
          id: stageId(lesson.id, 'guided'),
          kind: 'guided',
          title: `${title}: lesson`,
          right: live.results.filter(Boolean).length,
          total: items.length,
        },
        now,
      )
    })
    if (last) {
      const score = g.results.filter(Boolean).length
      showDone({
        title: 'Lesson played',
        score: { right: score, total: items.length },
        text: `Practice is open. The lesson is finished once ${PRACTICE.needed} of your last ${PRACTICE.window} are right on the first try.`,
      })
    }
  }

  const runner: Runner = {
    run: g.run,
    top,
    next: { label: last ? 'Finish the lesson' : 'Next position', press: onward },
    save: (edit, first) =>
      change((x, now) => {
        const mine = lessonOf(x.p, lesson.id)
        const live = (mine.guided ??= { at: 0, run: freshRun(), results: [] })
        edit(live.run)
        if (first !== undefined) live.results[at] ??= first
        // Three misses: the answer is shown and the position goes to my reviews.
        if (live.run.phase === 'shown' && g.run.phase !== 'shown')
          schedule(x, { type: 'position', id: item.id, lesson: lesson.id }, dayOf(now))
      }),
  }
  const playout = lesson.playouts?.find((p) => p.id === item.id)
  if (playout) return <PlayoutPlayer key={item.id} id={item.id} fen={playout.fen} side={playout.side} say={playout.say} runner={runner} mustWin />
  return <PositionPlayer key={item.id} guided={lesson.guided[at]} replies={replies} runner={runner} />
}

function Practice({ id, title }: { id: string; title: string }) {
  const { practice } = lessonEntry(id)
  return (
    <SetPlayer
      id={`practice:${id}`}
      title={title}
      stage="practice"
      themed={practice?.pattern.every((k) => k === 'puzzle')}
      finishLabel="Finish the lesson"
      onFinish={(set) => {
        const before = getState().p
        const { rank, column } = lessonEntry(id)
        const first = !peekLesson(before, id).doneAt
        const mine = rank === before.rank && column === currentColumn(before)
        const row = columnSquares(getState(), rank, column).find((q) => q.state === 'here')?.row
        const scored = results(set)
        const right = scored.slice(-PRACTICE.window).filter(Boolean).length
        change((x, now) => {
          lessonOf(x.p, id).doneAt ??= now.toISOString()
          x.p.firstUp = x.p.firstUp.filter((f) => f !== id)
          delete x.p.sets[set.id]
          finishStage(
            x,
            {
              id: stageId(id, 'practice'),
              kind: 'practice',
              title: `${title}: practice`,
              right,
              total: PRACTICE.window,
              theme: practice && new Set(practice.pattern).size === 1 ? (practice.theme ?? `drill-${practice.pattern[0]}`) : undefined,
            },
            now,
          )
        })
        showDone({
          title: first ? `Lesson finished: ${title}` : 'Practice finished',
          score: { right, total: PRACTICE.window, of: 'of the last ten right on the first try' },
          climb: first && mine && row !== undefined ? { rank, column, fromRow: row } : undefined,
          compare: true,
        })
      }}
    />
  )
}
