/** Closing the app at any moment loses nothing, and an export brings everything back. */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { answer, asked, board, move, press, reopen, start, tapSquare } from './driver'
import { atGuided, atQuestion, brandNew, busy, inGame, lessonFile, readingDone, stored, upTo, withGames, withToday } from './states'

/** The saved progress without the clock-driven parts, so two moments can be compared. */
const everything = async (page: Page) => {
  const s = await stored(page)
  return JSON.parse(JSON.stringify({ p: { ...s.p, today: null, lastExportAt: null }, attempts: s.attempts.map(({ id, ...a }) => a) }))
}

test('closing in the middle of a tapping question keeps the squares', async ({ page, context }) => {
  const p2 = await lessonFile('p2')
  await start(page, atQuestion(upTo('p2'), p2, 'p2-count-2'), '#/lesson/p2/questions')
  await tapSquare(page, 'c3')
  await tapSquare(page, 'e4')
  await expect(page.locator('.m-picked')).toHaveCount(2)
  const before = await everything(page)
  page = await reopen(context, page)
  // It opens where I left off, on the same question with the same squares.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/lesson/p2/questions')
  await expect(page.locator('.m-picked')).toHaveCount(2)
  expect(await everything(page)).toEqual(before)
  expect((await asked(page, p2)).question.id).toBe('p2-count-2')
})

test('closing after a wrong answer keeps the miss and the explanation', async ({ page, context }) => {
  const p2 = await lessonFile('p2')
  await start(page, atQuestion(upTo('p2'), p2, 'p2-count-3'), '#/lesson/p2/questions')
  const { question } = await asked(page, p2)
  await answer(page, question, false)
  const text = await page.locator('.coach-text').first().textContent()
  const before = await everything(page)
  page = await reopen(context, page)
  await expect(page.locator('[data-verdict="wrong"]')).toBeVisible()
  await expect(page.locator('.coach-text').first()).toHaveText(text!)
  expect(await everything(page)).toEqual(before)
})

test('closing in the middle of the guided lesson keeps the position and the tries', async ({ page, context }) => {
  const p2 = await lessonFile('p2')
  await start(page, atGuided(upTo('p2'), p2, 3), '#/lesson/p2/guided')
  await expect(page.getByText('4/')).toBeVisible()
  const g = p2.guided[3]
  const fen = await board(page).getAttribute('data-fen')
  // Any legal move that isn't accepted.
  const { legalUci } = await import('../../src/lib/chess')
  await move(page, legalUci(g.fen).find((m) => !g.steps[0].accept.includes(m) && m.length === 4)!)
  await expect(page.locator('[data-verdict="wrong"]')).toBeVisible()
  const before = await everything(page)
  page = await reopen(context, page)
  await expect(page.locator('[data-verdict="wrong"]')).toBeVisible()
  expect(await everything(page)).toEqual(before)
  await press(page)
  await expect(board(page)).toHaveAttribute('data-fen', fen!)
})

test('export, wipe and import bring back the same state', async ({ page, context }) => {
  const p3 = await lessonFile('p3')
  const full = withToday(withGames(readingDone(busy(upTo('p3')), p3)))
  await start(page, full, '#/about')
  const before = await everything(page)
  // A desktop browser downloads the file. On the iPhone the share sheet takes its place.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()])
  const file = await download.path()
  expect(download.suggestedFilename()).toMatch(/^eighth-rank-\d{4}-\d{2}-\d{2}\.json$/)
  expect(JSON.parse(readFileSync(file, 'utf8')).app).toBe('eighth-rank')

  // Wipe it, the way clearing the browser's data does.
  await start(page, brandNew(), '#/about')
  expect(await everything(page)).not.toEqual(before)
  await page.locator('[data-import]').setInputFiles(file)
  await expect(page.getByRole('alertdialog')).toContainText('replaces everything on this device')
  await page.getByRole('button', { name: 'Replace it' }).click()
  await expect(page.getByText('Imported.')).toBeVisible()
  expect(await everything(page)).toEqual(before)
  page = await reopen(context, page, '#/learn')
  await expect(page.getByText('The blunder check').first()).toBeVisible()
  expect(await everything(page)).toEqual(before)
})

test('a wrong file changes nothing and says so', async ({ page }) => {
  await start(page, busy(upTo('p3')), '#/about')
  const before = await everything(page)
  await page.locator('[data-import]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') })
  await expect(page.getByText(/Eighth Rank export/)).toBeVisible()
  expect(await everything(page)).toEqual(before)
})

test('closing during a game keeps every move, and the same answer comes back', async ({ page, context }) => {
  await start(page, inGame(upTo('p2'), 'e4 e5'), '#/game')
  await move(page, 'g1f3')
  await expect.poll(async () => (await stored(page)).p.game!.moves.length, { timeout: 15_000 }).toBe(4)
  const first = (await stored(page)).p.game!.moves
  // The same game again, closed while Otto is still thinking.
  await start(page, inGame(upTo('p2'), 'e4 e5'), '#/game')
  await move(page, 'g1f3')
  await expect.poll(async () => (await stored(page)).p.game!.moves.length).toBeGreaterThanOrEqual(3)
  page = await reopen(context, page)
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/game')
  await expect.poll(async () => (await stored(page)).p.game!.moves.length, { timeout: 15_000 }).toBe(4)
  expect((await stored(page)).p.game!.moves).toEqual(first)
})
