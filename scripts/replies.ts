/**
 * npm run replies [-- p2 p3]
 *
 * Works out what every wrong move in a lesson costs, and saves it beside the lesson, so the
 * coach can answer any mistake at once and offline. Run it after changing a lesson's positions.
 * The checker computes the same tables again and fails if they differ.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import type { ReplyTable } from '../src/content/types'
import { lessonIds, readLesson, replyFile, tableFor, tasksOf } from './lib/content'
import { withEngines } from './lib/engine'

const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const ids = lessonIds().filter((id) => !wanted.length || wanted.includes(id))
const jobs = (await Promise.all(ids.map(async (id) => tasksOf(await readLesson(id)).map((task) => ({ id, task }))))).flat()
const tables = await withEngines(jobs, (engine, { task }) => tableFor(engine, task))
mkdirSync(new URL('.', replyFile('x')), { recursive: true })
for (const id of ids) {
  const out: ReplyTable = {}
  jobs.forEach((j, i) => {
    if (j.id === id) out[j.task.fen] = tables[i]
  })
  // One position per line keeps the files small and the changes readable.
  const body = Object.entries(out).map(([fen, t]) => `${JSON.stringify(fen)}:${JSON.stringify(t)}`)
  writeFileSync(replyFile(id), `{\n${body.join(',\n')}\n}\n`)
  console.log(`${id}: ${Object.keys(out).length} positions, ${Object.values(out).reduce((n, t) => n + Object.keys(t.moves).length, 0)} wrong moves`)
}
process.exit(0)
