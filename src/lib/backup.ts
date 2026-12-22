/** Export and import: my whole progress as one file. */
import { BACKUP } from '../config'
import { dayOf, daysBetween } from './dates'
import { migrate, SAVE_VERSION, type Attempt, type Progress, type State } from './progress'

export type Backup = {
  app: 'eighth-rank'
  version: number
  exportedAt: string
  progress: Progress
  attempts: Attempt[]
}

export const makeBackup = (s: State, now: Date): Backup => ({
  app: 'eighth-rank',
  version: SAVE_VERSION,
  exportedAt: now.toISOString(),
  progress: s.p,
  attempts: s.attempts.map(({ id: _, ...a }) => a),
})

export const backupName = (now: Date) => `eighth-rank-${dayOf(now)}.json`

/** Reads a backup and brings it up to date. Throws a plain sentence if the file is wrong. */
export function readBackup(text: string, now: Date): State {
  let file: Partial<Backup>
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error("That file isn’t an Eighth Rank export. Pick the .json file the app saved.")
  }
  if (file?.app !== 'eighth-rank' || !file.progress || !Array.isArray(file.attempts))
    throw new Error("That file isn’t an Eighth Rank export. Pick the .json file the app saved.")
  return { p: migrate(file.progress, now), attempts: file.attempts.map(({ id: _, ...a }) => a) }
}

/** Two weeks since the last export, or since I started if I've never made one. */
export function exportDue(p: Progress, now: Date): number | null {
  const since = daysBetween(dayOf(new Date(p.lastExportAt ?? p.startedAt)), dayOf(now))
  return since >= BACKUP.remindAfterDays ? since : null
}
