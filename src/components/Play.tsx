/** The frame of every screen with a board: board, coach, one button. On the Mac the board is on the left. */
import type { ReactNode } from 'react'
import { STAGES, type Stage } from '../lib/gate'
import { CheckIcon, CloseIcon } from './icons'
import { useEnter } from './hooks'

type TopProps = {
  title: string
  onClose: () => void
  closeLabel?: string
  /** Where I am in the four stages of a lesson. */
  stage?: Stage
  count?: string
  children?: ReactNode
}

export function TopBar({ title, onClose, closeLabel = 'Close and go home', stage, count, children }: TopProps) {
  const now = stage ? STAGES.indexOf(stage) : -1
  return (
    <header className="top">
      <button className="icon-btn" onClick={onClose} aria-label={closeLabel}>
        <CloseIcon />
      </button>
      <div className="top-mid">
        <span className="top-title">{title}</span>
        {stage && (
          <span className="stages" role="img" aria-label={`Stage ${now + 1} of 4`}>
            {STAGES.map((s, i) => (
              <i key={s} className={i < now ? 'done' : i === now ? 'now' : ''} />
            ))}
          </span>
        )}
        {children}
      </div>
      <span className="top-count num">{count}</span>
    </header>
  )
}

type Props = {
  top: ReactNode
  board: ReactNode
  children: ReactNode
  /** The big button. Without a press, it's a line that says what I'm waiting for. */
  action: Action
  /** For a button that isn't the way forward, such as "I don't know". Enter doesn't press it. */
  quiet?: boolean
}

export type Action = { label: string; press?: () => void; disabled?: boolean }

export function Play({ top, board, children, action, quiet }: Props) {
  const { label, press, disabled } = action
  useEnter(press && !disabled && !quiet ? press : undefined)
  return (
    <div className="play">
      {top}
      <div className="play-body">
        <div className="play-board">{board}</div>
        <div className="play-side">
          <section className="panel" aria-live="polite">
            {children}
          </section>
          <footer className="play-action">
            {press ? (
              <button className={quiet ? 'btn quiet' : 'btn'} onClick={press} disabled={disabled} data-main>
                {label}
              </button>
            ) : (
              <p className="waiting" data-main>
                {label}
              </p>
            )}
          </footer>
        </div>
      </div>
    </div>
  )
}

type Verdict = 'right' | 'wrong'

/** What the coach says. A miss gets the solid white badge; a right answer gets a sand one. */
export function Coach({ verdict, head, children }: { verdict?: Verdict; head?: string; children: ReactNode }) {
  return (
    <div className={verdict ? `coach ${verdict}` : 'coach'} data-verdict={verdict}>
      {verdict && (
        <p className="verdict">
          <span className="verdict-badge">{verdict === 'right' ? <CheckIcon size={18} /> : <CloseIcon size={18} />}</span>
          {head ?? (verdict === 'right' ? 'Right' : 'Not that one')}
        </p>
      )}
      {!verdict && head && <p className="coach-head">{head}</p>}
      <div className="coach-text">{children}</div>
    </div>
  )
}

/** A slip of the reading, on white like the page it came from. */
export function Slip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="slip">
      <figcaption>{label}</figcaption>
      <div>{children}</div>
    </figure>
  )
}

/** Text with **bold** words. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
    </>
  )
}

type OptionsProps = {
  texts: string[]
  /** The order they're shown in. */
  order: number[]
  picked?: number
  /** After the answer. */
  right?: number
  onPick?: (i: number) => void
}

export function Options({ texts, order, picked, right, onPick }: OptionsProps) {
  const over = right !== undefined
  return (
    <div className="options" role="radiogroup">
      {order.map((i) => {
        const state = over ? (i === right ? 'right' : i === picked ? 'wrong' : 'off') : i === picked ? 'picked' : ''
        return (
          <button
            key={i}
            role="radio"
            aria-checked={i === picked}
            className={`option ${state}`}
            disabled={over}
            onClick={() => onPick?.(i)}
          >
            <span>{texts[i]}</span>
            {state === 'right' && <CheckIcon size={18} />}
            {state === 'wrong' && <CloseIcon size={18} />}
          </button>
        )
      })}
    </div>
  )
}
