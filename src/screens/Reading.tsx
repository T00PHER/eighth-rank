/** The white page. The questions open once every part of it has been on screen. */
import { useCallback, useEffect, useRef } from 'react'
import type { Block, Lesson } from '../content/types'
import { Board } from '../components/Board'
import { ArrowIcon, CloseIcon } from '../components/icons'
import { Rich } from '../components/Play'
import { useEnter } from '../components/hooks'
import { lessonNumber } from '../lib/path'
import { lessonOf, peekLesson } from '../lib/progress'
import { openReading, seeBlock } from '../lib/questions'
import { stageId } from '../lib/today'
import { tick } from '../lib/finish'
import { change, useApp } from '../lib/store'
import { currentStage } from '../lib/gate'
import { go } from '../router'

export function Reading({ lesson, title }: { lesson: Lesson; title: string }) {
  const s = useApp()
  const l = peekLesson(s.p, lesson.id)
  const page = useRef<HTMLElement>(null)
  // The questions close as soon as I'm back here, and I get a new set.
  useEffect(() => {
    change((x) => openReading(lessonOf(x.p, lesson.id)))
  }, [lesson.id])

  const see = useCallback(
    (id: string) => {
      change((x, now) => {
        const mine = lessonOf(x.p, lesson.id)
        const before = !!mine.readingDoneAt
        seeBlock(mine, lesson, id, now)
        if (!before && mine.readingDoneAt) tick(x, stageId(lesson.id, 'reading'), now)
      })
    },
    [lesson],
  )
  useSeen(page, l.readingDoneAt ? [] : lesson.reading.map((b) => b.id).filter((id) => !l.readingSeen.includes(id)), see)

  const done = !!l.readingDoneAt
  const total = lesson.reading.length
  const seen = done ? total : l.readingSeen.length
  const stage = currentStage(s, lesson.id)
  const label = !done ? 'Keep reading' : stage === 'questions' ? 'Answer the questions' : 'Back to the lesson'
  const press = () => {
    if (done) return go({ to: 'lesson', id: lesson.id, stage })
    const left = lesson.reading.find((b) => !l.readingSeen.includes(b.id))
    page.current?.querySelector(`[data-block="${left?.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  useEnter(press)
  return (
    <div className="reading">
      <header className="reading-top">
        <button className="icon-btn" onClick={() => go({ to: 'home' })} aria-label="Close and go home">
          <CloseIcon />
        </button>
        <span className="reading-bar" role="progressbar" aria-label="Read so far" aria-valuemin={0} aria-valuemax={total} aria-valuenow={seen}>
          <i style={{ width: `${(100 * seen) / total}%` }} />
        </span>
      </header>
      <article ref={page} className="page">
        <p className="page-lesson">Lesson {lessonNumber(lesson.id)}</p>
        <h1>{title}</h1>
        {l.sentBack && (
          <p className="page-back">Three of the first five were misses, so here’s the whole reading again. The questions after it will be new.</p>
        )}
        <Blocks blocks={lesson.reading} />
      </article>
      <footer className="reading-action">
        <button className={done ? 'btn' : 'btn quiet'} onClick={press} data-main>
          {label} {done && <ArrowIcon size={20} />}
        </button>
      </footer>
    </div>
  )
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b) => {
        if (b.kind === 'board')
          return (
            <figure key={b.id} data-block={b.id} className="page-board">
              <Board fen={b.fen} side={b.side} arrows={b.arrows} marks={Object.fromEntries((b.marks ?? []).map((m) => [m, 'ring' as const]))} />
              <figcaption>
                <Rich text={b.caption} />
              </figcaption>
            </figure>
          )
        if (b.kind === 'do')
          return (
            <aside key={b.id} data-block={b.id} className="page-do">
              <h2>In your next game</h2>
              <p>
                <Rich text={b.text} />
              </p>
            </aside>
          )
        return (
          <p key={b.id} data-block={b.id}>
            <Rich text={b.text} />
          </p>
        )
      })}
    </>
  )
}

/** Calls `see` for each block once most of it has been on screen. */
export function useSeen(page: React.RefObject<HTMLElement | null>, left: string[], see: (id: string) => void) {
  const key = left.join(' ')
  useEffect(() => {
    if (!key || !page.current) return
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const tall = e.intersectionRect.height >= (e.rootBounds?.height ?? innerHeight) * 0.5
          if (!e.isIntersecting || (e.intersectionRatio < 0.7 && !tall)) continue
          watch.unobserve(e.target)
          see((e.target as HTMLElement).dataset.block!)
        }
      },
      { threshold: [0.25, 0.5, 0.7, 0.9, 1] },
    )
    for (const id of key.split(' ')) {
      const el = page.current.querySelector(`[data-block="${id}"]`)
      if (el) watch.observe(el)
    }
    return () => watch.disconnect()
  }, [key, see, page])
}
