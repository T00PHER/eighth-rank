/** The placement test: every puzzle ends with a check or the answer, and waits for me before the next. */
import { expect, test, type Page } from '@playwright/test'
import { puzzleAt } from '../../src/lib/solve'
import { board, button, move, myMove, press, reopen, start } from './driver'
import { inPlacement, stored, tested, THREATENED } from './states'

const test10 = async (page: Page) => (await stored(page)).p.placement!
const count = (page: Page) => page.locator('.top-count')
const verdict = (page: Page) => page.locator('[data-verdict]')
const END = puzzleAt(THREATENED, THREATENED.moves.length - 1).fen

test('a solved puzzle gets a check, and the next one waits for the button @mac', async ({ page, context }) => {
  await start(page, await tested(THREATENED), '#/placement')
  await myMove(page)
  await move(page, 'd6f4')
  // The first of two moves: no check yet.
  await expect(page.getByText('White answered Kb1. Keep going.')).toBeVisible()
  await expect(verdict(page)).toHaveCount(0)
  await myMove(page)
  await move(page, 'f4h6')
  await expect(verdict(page)).toHaveAttribute('data-verdict', 'right')
  await expect(count(page)).toHaveText('10/24')
  await expect(page.locator('.board.active')).toHaveCount(0)
  expect((await test10(page)).answers[9]).toMatchObject({ id: 'te0Z7', right: true })
  // Closing the app here loses nothing and counts nothing twice.
  page = await reopen(context, page, '#/placement')
  await expect(verdict(page)).toHaveAttribute('data-verdict', 'right')
  await expect(button(page)).toHaveText('Next puzzle')
  await press(page)
  await expect(count(page)).toHaveText('11/24')
  await expect(button(page)).toHaveText('I don’t know')
  expect((await test10(page)).answers).toHaveLength(10)
})

test('a wrong move ends the puzzle: my move with a cross on it, then the answer @mac', async ({ page }) => {
  await start(page, await tested(THREATENED), '#/placement')
  await myMove(page)
  await move(page, 'e8e7')
  await expect(page.locator('.board .glyph.wrong')).toBeVisible()
  await expect(verdict(page)).toContainText('The move was Qf4+')
  // The board goes back and plays the answer to its end.
  await expect(board(page)).toHaveAttribute('data-fen', END)
  await expect(page.locator('.board .glyph.wrong')).toHaveCount(0)
  await expect(button(page)).toHaveText('Next puzzle')
  expect((await test10(page)).answers[9]).toMatchObject({ id: 'te0Z7', right: false })
  await press(page)
  await expect(count(page)).toHaveText('11/24')
})

test('“I don’t know” shows the answer and counts as one miss @mac', async ({ page }) => {
  await start(page, await tested(THREATENED), '#/placement')
  await press(page)
  await expect(verdict(page)).toContainText('The move was Qf4+')
  await expect(board(page)).toHaveAttribute('data-fen', END)
  const { answers } = await test10(page)
  expect(answers).toHaveLength(10)
  expect(answers[9]).toMatchObject({ id: 'te0Z7', right: false })
})

test('tapping Next twice doesn’t give up on the puzzle after it', async ({ page }) => {
  await start(page, await tested(THREATENED, { step: 2, phase: 'solved', last: { move: 'f4h6' } }, true), '#/placement')
  await expect(button(page)).toHaveText('Next puzzle')
  const { x, y, width, height } = (await button(page).boundingBox())!
  const tap = () => page.touchscreen.tap(x + width / 2, y + height / 2)
  await tap()
  await expect(button(page)).toHaveText('I don’t know')
  await tap()
  await myMove(page)
  const { answers, current } = await test10(page)
  expect([answers.length, current!.run.phase]).toEqual([10, 'ask'])
})

test('after the last puzzle comes the result', async ({ page }) => {
  await start(page, await inPlacement(23), '#/placement')
  await expect(count(page)).toHaveText('24/24')
  await press(page)
  await expect(verdict(page)).toBeVisible()
  await expect(count(page)).toHaveText('24/24')
  await expect(button(page)).toHaveText('Finish the puzzles')
  await press(page)
  await expect(page.getByRole('heading', { name: 'You’re a Pawn' })).toBeVisible()
})
