/** The frame of the five tabs: the page, the big button that says what's next, and the tabs under it. */
import { createContext, useEffect, useState, type ReactNode } from 'react'
import { isOpen, type Door } from '../lib/gate'
import { useApp } from '../lib/store'
import { nextUp } from '../lib/today'
import { go, href } from '../router'
import { useEnter } from './hooks'
import { GearIcon, HomeIcon, LearnIcon, PlayIcon, ProgressIcon, PuzzleIcon } from './icons'

const TABS = [
  { to: 'home', name: 'Home', Icon: HomeIcon },
  { to: 'learn', name: 'Learn', Icon: LearnIcon },
  { to: 'puzzles', name: 'Puzzles', Icon: PuzzleIcon },
  { to: 'play', name: 'Play', Icon: PlayIcon },
  { to: 'progress', name: 'Progress', Icon: ProgressIcon },
] as const

/** Says why a locked tab or card doesn't open. */
export const LockedNote = createContext(() => {})

type Props = {
  at: Door['to']
  title?: string
  /** What the big button does here, when it isn't the next step on my path. */
  main?: { label: string; press: () => void }
  children: ReactNode
}

export function Shell({ at, title, main, children }: Props) {
  const s = useApp()
  const up = nextUp(s)
  const press = main?.press ?? (() => go(up.door))
  useEnter(press)
  const [note, setNote] = useState(0)
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(0), 3500)
    return () => clearTimeout(id)
  }, [note])
  const locked = () => setNote((n) => n + 1)
  return (
    <div className="shell">
      <main className="shell-page" data-screen={at}>
        {title && (
          <header className="page-head">
            <h1>{title}</h1>
          </header>
        )}
        <LockedNote value={locked}>{children}</LockedNote>
      </main>
      <div className="dock">
        <p className="dock-note" role="status">
          {note > 0 && 'That opens after the placement test.'}
        </p>
        <button className="btn" onClick={press} data-main>
          {main?.label ?? up.label}
        </button>
        <nav className="tabs" aria-label="Main">
          <span className="rail-name">Eighth Rank</span>
          {TABS.map(({ to, name, Icon }) => {
            const door: Door = { to }
            const open = isOpen(s, door)
            return (
              <a
                key={to}
                href={href(door)}
                className={at === to ? 'on' : ''}
                aria-current={at === to ? 'page' : undefined}
                aria-disabled={!open || undefined}
                onClick={(e) => {
                  e.preventDefault()
                  if (open) go(door)
                  else locked()
                }}
              >
                <span className="tab-icon">
                  <Icon />
                </span>
                <span>{name}</span>
              </a>
            )
          })}
          <a
            href={href({ to: 'about' })}
            className={at === 'about' ? 'rail-only on' : 'rail-only'}
            onClick={(e) => {
              e.preventDefault()
              go({ to: 'about' })
            }}
          >
            <GearIcon />
            <span>Settings</span>
          </a>
        </nav>
      </div>
    </div>
  )
}
