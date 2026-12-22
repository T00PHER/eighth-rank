import type { ReactNode } from 'react'
import { SKILLS } from '../config'
import { DRILL_NAMES, lessonEntry, THEME_NAMES } from '../content/catalog'
import { THEME_PICTURES } from '../content/pictures'
import { CheckIcon, LockIcon } from '../components/icons'
import { Picture } from '../components/Picture'
import { Shell } from '../components/Shell'
import { dayOf, daysBetween, sayDay } from '../lib/dates'
import { ALL_THEMES, isOpen, type Door } from '../lib/gate'
import { dueReviews, lessonNumber, skillName } from '../lib/path'
import type { State } from '../lib/progress'
import { practiceSkills } from '../lib/sets'
import { useApp } from '../lib/store'
import { lessonView, reviewView, skillView } from '../lib/views'
import { go } from '../router'

export function PuzzlesTab() {
  const s = useApp()
  const due = dueReviews(s).length
  const ahead = s.p.reviews.length - due
  const today = dayOf(new Date())
  const soon = s.p.reviews.map((r) => r.due).filter((d) => d > today).sort()[0]
  const weak = practiceSkills(s).slice(0, 2)
  const back = due ? reviewView(s) : null
  const written = ALL_THEMES.filter((t) => lessonEntry(t.lesson).written)
  return (
    <Shell at="puzzles" title="Puzzles">
      <div className="doors">
        <Door
          s={s}
          door={{ to: 'review' }}
          head={due ? `${due} to review` : 'Nothing to review today'}
          text={ahead ? `${ahead} more on the way, the next ${whenText(soon, today)}.` : 'Every miss comes back after 1, 3, 7 and 21 days.'}
          needs={due > 0}
        >
          {back ? (
            <Picture view={back} />
          ) : (
            <span className="picture tile">
              <CheckIcon size={52} />
            </span>
          )}
        </Door>
        <Door
          s={s}
          door={{ to: 'weak' }}
          head="Ten in your weakest skills"
          text={weak.length ? weak.map((k) => `${skillName(k)} ${Math.round(s.p.ratings.skills[k].r)}`).join(', ') : 'Opens once you pass the questions of lesson 2.'}
        >
          <Picture view={weak.length ? skillView(s, weak[0]) : lessonView('p2')} />
        </Door>
      </div>
      <h2 className="list-head">Themes</h2>
      <ul className="themes">
        {written.map(({ id, lesson }) => {
          const drill = id.startsWith('drill-')
          const name = drill ? DRILL_NAMES[id.slice(6)].name : THEME_NAMES[id].name
          const open = isOpen(s, { to: 'theme', id })
          const skill = SKILLS.find((k) => k.themes.includes(id))
          const tries = s.attempts.filter((a) => a.theme === id && a.where !== 'placement').slice(-20)
          const right = tries.filter((a) => a.right).length
          return (
            <li key={id}>
              <button disabled={!open} onClick={() => go({ to: 'theme', id })} data-theme={id}>
                <Picture view={THEME_PICTURES[id]} />
                <span className="theme-text">
                  <b>{name}</b>
                  <small>
                    {open
                      ? tries.length
                        ? `${right} of your last ${tries.length} right on the first try`
                        : 'Not tried yet'
                      : `Opens with the questions of lesson ${lessonNumber(lesson)}`}
                  </small>
                </span>
                {open ? <span className="theme-kind">{drill ? 'Drill' : skill?.name ?? 'Attack'}</span> : <LockIcon size={18} />}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="foot-note">Puzzles change your rating. Drills don’t, because nobody has measured how hard they are.</p>
    </Shell>
  )
}

const whenText = (day: string | undefined, today: string) => {
  if (!day) return 'soon'
  const gap = daysBetween(today, day)
  return gap === 1 ? 'tomorrow' : gap < 7 ? `in ${gap} days` : `on ${sayDay(day, '9999-01-01')}`
}

function Door({ s, door, head, text, needs, children }: { s: State; door: Door; head: string; text: string; needs?: boolean; children: ReactNode }) {
  const open = isOpen(s, door)
  return (
    <button className="door" disabled={!open} onClick={() => go(door)}>
      {children}
      <span>
        <b>
          {head}
          {needs && <span className="needs">Due</span>}
        </b>
        <small>{text}</small>
      </span>
    </button>
  )
}
