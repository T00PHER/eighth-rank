/** Addresses. They live after the #, so any static host can serve the app from any folder. */
import { useSyncExternalStore } from 'react'
import { RANKS, SKILLS, type RankId, type SkillId } from './config'
import { STAGES, type Door, type Stage } from './lib/gate'

export function parse(hash: string): Door {
  const [to = '', a = '', b = ''] = hash.replace(/^#?\/?/, '').split('/').map(decodeURIComponent)
  const rank = RANKS.find((r) => r.id === a)?.id as RankId | undefined
  switch (to) {
    case 'learn':
    case 'puzzles':
    case 'play':
    case 'game':
    case 'progress':
    case 'about':
    case 'install':
    case 'placement':
    case 'weak':
    case 'review':
    case 'refresher':
    case 'promotion':
      return { to }
    case 'lesson':
      return { to, id: a, stage: STAGES.includes(b as Stage) ? (b as Stage) : undefined }
    case 'theme':
      return { to, id: a }
    case 'checkpoint':
      if (rank) return { to, rank, column: Number(b) - 1 }
      break
    case 'exam':
      if (rank) return { to, rank }
      break
    case 'retry':
      if (SKILLS.some((s) => s.id === a)) return { to, skill: a as SkillId }
      break
  }
  return { to: 'home' }
}

export function href(door: Door): string {
  switch (door.to) {
    case 'home':
      return '#/'
    case 'lesson':
      return `#/lesson/${door.id}${door.stage ? `/${door.stage}` : ''}`
    case 'theme':
      return `#/theme/${door.id}`
    case 'checkpoint':
      return `#/checkpoint/${door.rank}/${door.column + 1}`
    case 'exam':
      return `#/exam/${door.rank}`
    case 'retry':
      return `#/retry/${door.skill}`
    default:
      return `#/${door.to}`
  }
}

const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())
addEventListener('hashchange', tell)
addEventListener('popstate', tell)

export const useHash = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => location.hash,
  )

export function go(door: Door, replace = false) {
  const to = href(door)
  if (to === location.hash) return
  if (replace) history.replaceState(null, '', to)
  else history.pushState(null, '', to)
  tell()
}

/** Screens with a board on them. Opening the app puts me back on one of these if I left it unfinished. */
export const isActivity = (door: Door) =>
  !['home', 'learn', 'puzzles', 'play', 'progress', 'about', 'install', 'promotion'].includes(door.to)
