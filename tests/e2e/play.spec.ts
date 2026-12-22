/** A whole game against Otto in the browser, with his real moves. */
import { expect, test } from '@playwright/test'
import { Chess, legalUci, playUci } from '../../src/lib/chess'
import { seeded } from '../../src/lib/random'
import { button, hit, move, press, start } from './driver'
import { stored, upTo } from './states'

test('I can start a game from the Play tab, play it to the end, and it ticks today’s game', async ({ page }) => {
  test.setTimeout(120_000)
  await start(page, upTo('p2'), '#/play')
  await expect(page.getByText('Otto').first()).toBeVisible()
  await press(page)
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/game')
  const rng = seeded(7)
  for (let i = 0; i < 140; i++) {
    const { p } = await stored(page)
    const g = p.game!
    if (g.over) break
    const table = new Chess()
    for (const m of g.moves) table.move(m)
    if (table.isGameOver()) break
    if (table.turn() !== g.side) {
      // Otto thinks, and then the board is mine again.
      await expect.poll(async () => (await stored(page)).p.game!.moves.length, { timeout: 15_000 }).toBe(g.moves.length + 1)
      continue
    }
    const fen = table.fen()
    // Captures first, so the game gets somewhere, and never a pause to think.
    const all = legalUci(fen)
    const takes = all.filter((m) => playUci(fen, m)!.move.captured)
    const pool = takes.length && rng() < 0.7 ? takes : all
    await move(page, pool[Math.floor(rng() * pool.length)])
    await expect.poll(async () => (await stored(page)).p.game!.moves.length, { timeout: 15_000 }).toBeGreaterThan(g.moves.length)
    // A long game gets resigned, which has its own button.
    if (i > 60) {
      await hit(page.getByRole('button', { name: 'Resign', exact: true }))
      await hit(page.getByRole('button', { name: 'Resign', exact: true }))
      break
    }
  }
  await expect.poll(async () => !!(await stored(page)).p.game?.over, { timeout: 15_000 }).toBe(true)
  await expect(button(page)).toBeVisible()
  const { p } = await stored(page)
  expect(p.games.length).toBe(1)
  const step = p.today!.plan.find((s) => s.kind === 'game')!
  expect(p.today!.done).toContain(step.id)
})
