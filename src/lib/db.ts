/** Saving, in IndexedDB through Dexie. Two tables: one document with my progress, one row per try. */
import Dexie, { type EntityTable } from 'dexie'
import type { Attempt, Progress } from './progress'

/** `progress` is the one in use. `version-1` is how it was before an update left version 1 behind. */
type Doc = { key: 'progress' | `version-${number}`; value: Progress }

export const DB_NAME = 'eighth-rank'

class Database extends Dexie {
  docs!: EntityTable<Doc, 'key'>
  attempts!: EntityTable<Attempt, 'id'>
  constructor() {
    super(DB_NAME)
    this.version(1).stores({ docs: 'key', attempts: '++id' })
  }
}

export const db = new Database()

export async function loadSaved(): Promise<{ progress: Progress | null; attempts: Attempt[] }> {
  return db.transaction('r', db.docs, db.attempts, async () => ({
    progress: (await db.docs.get('progress'))?.value ?? null,
    attempts: await db.attempts.toArray(),
  }))
}

/**
 * Saves the document and any new tries together, so one can't land without the other. The first
 * save after an update that changed the format keeps the old document too, so if the update got
 * something wrong, the next one can put it right.
 */
export async function save(progress: Progress, added: Attempt[]) {
  await db.transaction('rw', db.docs, db.attempts, async () => {
    const before = (await db.docs.get('progress'))?.value
    if (before && before.version > progress.version) throw new NewerSave()
    if (before && before.version < progress.version) await db.docs.put({ key: `version-${before.version}`, value: before })
    await db.docs.put({ key: 'progress', value: progress })
    if (added.length) await db.attempts.bulkAdd(added)
  })
}

/** An old copy of the app, still open somewhere, must not write over what a newer one saved. */
export class NewerSave extends Error {
  message = 'A newer version of the app has saved your progress. Close the app and open it again.'
}

/** Swaps everything for an imported file, in one step: if it fails, the old progress stays. */
export async function replaceAll(progress: Progress, attempts: Attempt[]) {
  await db.transaction('rw', db.docs, db.attempts, async () => {
    await db.attempts.clear()
    await db.attempts.bulkAdd(attempts)
    await db.docs.put({ key: 'progress', value: progress })
  })
}
