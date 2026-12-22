/** Lessons load one at a time, so the app starts fast however many there are. */
import type { Lesson, ReplyTable } from './types'

const lessons = import.meta.glob<{ default: Lesson }>('./lessons/*.ts')
const replies = import.meta.glob<{ default: ReplyTable }>('./replies/*.json')

export type Loaded = { lesson: Lesson; replies: ReplyTable }

const cache = new Map<string, Promise<Loaded>>()

export function loadLesson(id: string): Promise<Loaded> {
  let hit = cache.get(id)
  if (!hit) {
    const lesson = lessons[`./lessons/${id}.ts`]
    const table = replies[`./replies/${id}.json`]
    if (!lesson) return Promise.reject(new Error(`Lesson ${id} isn’t written yet.`))
    hit = Promise.all([lesson(), table?.() ?? { default: {} }]).then(([l, r]) => ({ lesson: l.default, replies: r.default }))
    hit.catch(() => cache.delete(id))
    cache.set(id, hit)
  }
  return hit
}
