import type { ReactNode } from 'react'
import type { Action } from './Play'

/** A board-sized gap while something loads, so nothing jumps when it arrives. */
export function Wait({ top, text, action }: { top?: ReactNode; text: string; action?: Action }) {
  return (
    <div className="play">
      {top}
      <div className="play-body">
        <div className="play-board">
          <div className="board blank" />
        </div>
        <div className="play-side">
          <section className="panel" aria-live="polite">
            <p className="coach-text">{text}</p>
          </section>
          <footer className="play-action">
            {action && (
              <button className="btn" onClick={action.press} disabled={action.disabled}>
                {action.label}
              </button>
            )}
          </footer>
        </div>
      </div>
    </div>
  )
}
