/** A plain page with one button: rules before an exam, a result, the first steps. */
import type { ReactNode } from 'react'
import { CloseIcon } from '../components/icons'
import type { Action } from '../components/Play'
import { useEnter } from '../components/hooks'

type Props = { title: string; onClose?: () => void; action?: Action; extra?: ReactNode; children: ReactNode; className?: string }

export function Page({ title, onClose, action, extra, children, className = '' }: Props) {
  useEnter(action && !action.disabled ? action.press : undefined)
  return (
    <div className={`sheet ${className}`}>
      <header className="sheet-top">
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label="Close and go home">
            <CloseIcon />
          </button>
        )}
      </header>
      <main className="sheet-body">
        <h1>{title}</h1>
        {children}
      </main>
      {(action || extra) && (
        <footer className="sheet-action">
          {action && (
            <button className="btn" onClick={action.press} disabled={action.disabled} data-main>
              {action.label}
            </button>
          )}
          {extra}
        </footer>
      )}
    </div>
  )
}
