import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportDue, makeBackup, readBackup } from '../../src/lib/backup'
import { db, loadSaved, replaceAll, save } from '../../src/lib/db'
import { freshProgress, lessonOf, migrate, SAVE_VERSION, type Attempt } from '../../src/lib/progress'
import { at, placed } from './helpers'

const now = at('2026-12-21')
const attempt: Attempt = { at: now.toISOString(), day: '2026-12-21', kind: 'puzzle', ref: 'uviK0', right: true, where: 'practice:p2' }

beforeEach(async () => {
  await db.docs.clear()
  await db.attempts.clear()
})

describe('saving', () => {
  it('brings back exactly what was saved', async () => {
    const s = placed()
    lessonOf(s.p, 'p2').gate = {
      round: 2,
      order: ['c1', 'c2'],
      at: 1,
      question: 'q',
      options: [2, 0, 1],
      draft: { squares: ['c3'] },
      phase: 'ask',
      passed: ['c1'],
      tried: ['c1'],
      firstMisses: 1,
    }
    await save(s.p, [attempt])
    const back = await loadSaved()
    expect(back.progress).toEqual(s.p)
    expect(back.attempts).toMatchObject([attempt])
  })

  it('exports, wipes and imports to the same state', async () => {
    const s = placed()
    lessonOf(s.p, 'p1').doneAt = now.toISOString()
    s.attempts.push(attempt)
    const text = JSON.stringify(makeBackup(s, now))
    await db.docs.clear()
    const back = readBackup(text, now)
    await replaceAll(back.p, back.attempts)
    const saved = await loadSaved()
    expect(saved.progress).toEqual(s.p)
    expect(saved.attempts).toMatchObject(s.attempts)
  })

  it('keeps unknown lessons and fills in fields added later', () => {
    const old = freshProgress(now) as unknown as Record<string, unknown>
    delete old.checkpoints
    old.lessons = { n9: { readingSeen: ['x'], asked: {}, misses: {}, secondDue: [], doneAt: 'then' } }
    const p = migrate(old as never, now)
    expect(p.checkpoints).toEqual({})
    expect(p.lessons.n9.doneAt).toBe('then')
    expect(p.version).toBe(SAVE_VERSION)
  })

  it('turns away the wrong file and a newer save, in plain words', () => {
    expect(() => readBackup('not json', now)).toThrow('Eighth Rank export')
    expect(() => readBackup('{"app":"other"}', now)).toThrow('Eighth Rank export')
    const newer = { ...makeBackup(placed(), now), progress: { ...placed().p, version: 99 } }
    expect(() => readBackup(JSON.stringify(newer), now)).toThrow('newer version')
  })

  it('asks for an export after two weeks', () => {
    const p = freshProgress(at('2026-12-01'))
    expect(exportDue(p, at('2026-12-14'))).toBeNull()
    expect(exportDue(p, at('2026-12-15'))).toBe(14)
    p.lastExportAt = at('2026-12-10').toISOString()
    expect(exportDue(p, at('2026-12-15'))).toBeNull()
  })
})
