/**
 * The state of the app. Every change is made here and saved at once, so closing the app
 * mid-question loses nothing.
 */
import { useSyncExternalStore } from 'react'
import { dayOf } from './dates'
import { loadSaved, NewerSave, replaceAll, save } from './db'
import { unlockExam } from './path'
import { freshProgress, migrate, type State } from './progress'
import { planToday } from './today'

let state: State | null = null
let saveError: string | null = null
let queue: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useApp = (): State => useSyncExternalStore(subscribe, () => state!)
export const useSaveError = () => useSyncExternalStore(subscribe, () => saveError)
export const getState = () => state!

/** Other tabs open on the same progress reload it when this one saves. */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('eighth-rank')

async function read() {
  const saved = await loadSaved()
  const now = new Date()
  state = { p: saved.progress ? migrate(saved.progress, now) : freshProgress(now), attempts: saved.attempts }
}

export async function openStore() {
  await read()
  if (channel)
    channel.onmessage = async () => {
      await queue
      await read()
      tell()
    }
  // Ask the browser not to clear this under storage pressure.
  navigator.storage?.persist?.().catch(() => {})
}

/** Changes the state and saves it. `edit` works on a copy, so nothing on screen changes halfway. */
export function change<T>(edit: (s: State, now: Date) => T): T {
  const before = state!
  const next: State = { p: structuredClone(before.p), attempts: before.attempts.slice() }
  const now = new Date()
  const answer = edit(next, now)
  unlockExam(next.p, now)
  if (next.p.placedAt && next.p.today?.day !== dayOf(now)) next.p.today = planToday(next, now)
  state = next
  const added = next.attempts.slice(before.attempts.length)
  queue = queue
    .then(() => save(next.p, added))
    .then(() => {
      channel?.postMessage('saved')
      if (saveError) {
        saveError = null
        tell()
      }
    })
    .catch((e: unknown) => {
      saveError = e instanceof NewerSave ? e.message : `${e instanceof Error ? e.message : String(e)}. Free up some storage, then answer again.`
      tell()
    })
  tell()
  return answer
}

/** Replaces everything with an imported file. */
export async function restore(next: State) {
  await queue
  await replaceAll(next.p, next.attempts)
  state = next
  channel?.postMessage('saved')
  tell()
}

/** Resolves once everything changed so far has been written. */
export const saved = () => queue
