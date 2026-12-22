import { useEffect, useState, type ReactNode } from 'react'
import type { Question, ReplyTable } from '../content/types'
import { playUci } from '../lib/chess'
import type { Answer } from '../lib/progress'
import { isRight } from '../lib/questions'
import { sound } from '../lib/sound'
import { whyWrong } from '../lib/why'
import { Board, type Mark } from './Board'
import { Coach, Options, Play, Rich, Slip, type Action } from './Play'
import { usePlayback, type Frame } from './playback'

type Draft = { option?: number; squares?: string[] }

type Props = {
  top: ReactNode
  q: Question
  options?: number[]
  draft?: Draft
  /** Set once I've answered. */
  answer?: Answer
  replies: ReplyTable
  /** The part of the reading that covers it, shown after a miss. */
  paragraph?: string
  onDraft: (d: Draft) => void
  onAnswer: (a: Answer) => void
  /** The button after an answer. */
  next: Action
  /** A line before the question, the first time. */
  intro?: string
  /** No sound that gives the answer away. */
  silent?: boolean
}

export function QuestionView({ top, q, options, draft, answer, replies, paragraph, onDraft, onAnswer, next, intro, silent }: Props) {
  const right = answer ? isRight(q, answer) : null
  // Drags and quick taps show at once, before the save comes back.
  const [squares, setSquares] = useState<string[]>(draft?.squares ?? [])
  useEffect(() => {
    setSquares(draft?.squares ?? [])
  }, [q.id, answer === undefined])

  const submit = (a: Answer) => {
    if (!silent) sound(isRight(q, a) ? 'right' : 'wrong')
    onAnswer(a)
  }

  const frames: Frame[] = [{ fen: q.fen }]
  let wrongLine: string[] = []
  const move = answer && 'move' in answer ? answer.move : null
  if (move) {
    const after = playUci(q.fen, move)
    if (after) {
      frames[0] = { fen: after.fen, last: move }
      wrongLine = replies[q.fen]?.moves[move]?.[1].split(' ').filter(Boolean) ?? []
      const reply = !right && wrongLine[0] ? playUci(after.fen, wrongLine[0]) : null
      if (reply) frames.push({ fen: reply.fen, last: wrongLine[0] })
    }
  }
  const shown = usePlayback(frames, `${q.id}/${move ?? ''}`, 750)

  const marks: Record<string, Mark> = {}
  for (const m of q.marks ?? []) marks[m] = 'ring'
  if (q.kind === 'tap') {
    const picked = answer && 'squares' in answer ? answer.squares : squares
    if (answer) {
      for (const s of q.answer) marks[s] = picked.includes(s) ? 'right' : 'missed'
      for (const s of picked) if (!q.answer.includes(s)) marks[s] = 'wrong'
    } else for (const s of picked) marks[s] = 'picked'
  }
  if (move && right) marks[move.slice(2, 4)] = 'right'
  if (move && right === false && shown.over) marks[(shown.last ?? move).slice(2, 4)] = 'wrong'

  const toggle = (s: string) => {
    const now = squares.includes(s) ? squares.filter((x) => x !== s) : [...squares, s]
    setSquares(now)
    onDraft({ squares: now })
  }

  let action: Action = next
  if (!answer) {
    if (q.kind === 'choice')
      action = {
        label: 'Check my answer',
        disabled: draft?.option === undefined,
        press: () => submit({ option: draft!.option! }),
      }
    else if (q.kind === 'tap')
      action = {
        label: squares.length ? `Check ${squares.length} square${squares.length === 1 ? '' : 's'}` : 'Tap the squares',
        disabled: !squares.length,
        press: () => submit({ squares }),
      }
    else action = { label: 'Play your move on the board' }
  }

  return (
    <Play
      top={top}
      action={action}
      board={
        <Board
          fen={shown.fen}
          side={q.side}
          last={shown.last}
          marks={marks}
          arrows={answer ? [] : q.arrows}
          onTap={!answer && q.kind === 'tap' ? toggle : undefined}
          onMove={!answer && q.kind === 'play' ? (m) => submit({ move: m }) : undefined}
        />
      }
    >
      {right === null && (
        <Coach>
          {intro && <span className="intro">{intro}</span>}
          <Rich text={q.ask} />
        </Coach>
      )}
      {right === true && (
        <Coach verdict="right">
          <Rich text={q.why} />
        </Coach>
      )}
      {right === false && (
        <Coach verdict="wrong">
          <Rich text={whyWrong(q, answer!, replies)} />
        </Coach>
      )}
      {right === false && paragraph && (
        <Slip label="From the reading">
          <Rich text={paragraph} />
        </Slip>
      )}
      {right !== false && q.kind === 'choice' && (
        <Options
          texts={q.options.map((o) => (typeof o === 'string' ? o : o.text))}
          order={options ?? q.options.map((_, i) => i)}
          picked={answer && 'option' in answer ? answer.option : draft?.option}
          right={answer ? 0 : undefined}
          onPick={(option) => onDraft({ option })}
        />
      )}
    </Play>
  )
}
