/** Saving, in IndexedDB through Dexie. Two tables: one document with my progress, one row per try. */
import Dexie, { type EntityTable } from 'dexie'
import type { Attempt, Progress } from './progress'

type Doc = { key: 'progress'; value: Progress }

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

/** Saves the document and any new tries together, so one can't land without the other. */
export async function save(progress: Progress, added: Attempt[]) {
  await db.transaction('rw', db.docs, db.attempts, async () => {
    await db.docs.put({ key: 'progress', value: progress })
    if (added.length) await db.attempts.bulkAdd(added)
  })
}

/** Swaps everything for an imported file, in one step: if it fails, the old progress stays. */
export async function replaceAll(progress: Progress, attempts: Attempt[]) {
  await db.transaction('rw', db.docs, db.attempts, async () => {
    await db.attempts.clear()
    await db.attempts.bulkAdd(attempts)
    await db.docs.put({ key: 'progress', value: progress })
  })
}
