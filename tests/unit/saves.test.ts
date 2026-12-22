/** Progress saved by any version of the app opens in this one, with nothing lost. */
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, NewerSave, save } from '../../src/lib/db'
import { columnSquares, currentColumn } from '../../src/lib/path'
import { migrate, SAVE_VERSION } from '../../src/lib/progress'
import { nextUp, planToday } from '../../src/lib/today'
import { lost, savesOf } from '../saves/saves'
import { at } from './helpers'

const now = at('2026-12-30')
const versions = Array.from({ length: SAVE_VERSION }, (_, i) => i + 1)

describe('saves of every version', () => {
  it.each(versions)('version %i: every state opens, whole', (version) => {
    const saves = savesOf(version)
    expect(saves.length).toBeGreaterThan(20)
    for (const { name, state } of saves) {
      expect(state.p.version, name).toBe(version)
      const p = migrate(structuredClone(state.p), now)
      expect(lost(state.p, p), name).toEqual([])
      expect(p.version, name).toBe(SAVE_VERSION)
      // And the rules can go on from it.
      const s = { p, attempts: state.attempts }
      expect(nextUp(s, now).label, name).toBeTruthy()
      if (p.placedAt) expect(planToday(s, now).plan.length, name).toBeGreaterThan(0)
      if (p.rank !== 'king') expect(columnSquares(s, p.rank, currentColumn(p)), name).toHaveLength(8)
    }
  })

  it('keeps the right moves of a half-played placement puzzle, and lets a secret miss go', () => {
    const step = (name: string) => {
      const { state } = savesOf(1).find((s) => s.name === name)!
      return migrate(structuredClone(state.p), now).placement!.current!.run.step
    }
    expect(step('placement-one-right')).toBe(2)
    expect(step('placement-reply-due')).toBe(2)
    expect(step('placement-mated')).toBe(0)
  })
})

describe('an update that changes the format', () => {
  const [{ state }] = savesOf(1)
  beforeEach(async () => {
    await db.docs.clear()
    await db.attempts.clear()
    await db.docs.put({ key: 'progress', value: state.p })
  })

  it('keeps the old document beside the new one', async () => {
    const p = migrate(structuredClone(state.p), now)
    await save(p, [])
    await save({ ...p, chesscom: 612 }, [])
    expect((await db.docs.get('version-1'))!.value).toEqual(state.p)
    expect((await db.docs.get('progress'))!.value).toEqual({ ...p, chesscom: 612 })
  })

  it('can’t be undone by an old copy of the app that is still open', async () => {
    const p = migrate(structuredClone(state.p), now)
    await save(p, [])
    await expect(save(state.p, state.attempts)).rejects.toThrow(NewerSave)
    expect((await db.docs.get('progress'))!.value).toEqual(p)
    expect(await db.attempts.count()).toBe(0)
  })
})
