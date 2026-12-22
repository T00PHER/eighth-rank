/** The placement test when a game ends before the puzzle does. */
import { expect, test } from '@playwright/test'
import { button, move, myMove, press, reopen, start } from './driver'
import { stored, tested, THREATENED } from './states'

test('a reply that checkmates me ends the puzzle, and the test goes on @mac', async ({ page, context }) => {
  await start(page, await tested(THREATENED), '#/placement')
  await myMove(page)
  await expect(button(page)).toHaveText('I don’t know')
  await move(page, 'e8e7')
  await expect(page.getByText('Checkmate')).toBeVisible({ timeout: 15_000 })
  await expect(button(page)).toHaveText('Next puzzle')
  expect((await stored(page)).p.placement!.current!.played).toEqual(['e8e7', 'd3h7'])
  // The board has nothing left to play, and closing the app here loses nothing.
  await expect(page.locator('.board.active')).toHaveCount(0)
  page = await reopen(context, page, '#/placement')
  await expect(button(page)).toHaveText('Next puzzle')
  await press(page)
  const answers = async () => (await stored(page)).p.placement!.answers
  await expect.poll(async () => (await answers()).length).toBe(10)
  expect((await answers())[9]).toMatchObject({ id: 'te0Z7', right: false })
  await myMove(page)
  await expect(button(page)).toHaveText('I don’t know')
})
