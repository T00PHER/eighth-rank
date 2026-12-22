/** The published app, used the way a new learner would: first start, placement test, a game, then no network. */
import { expect, test, type Page } from '@playwright/test'
import { board, button, hit, move, myMove, press } from '../e2e/driver'
import { stored } from '../e2e/states'

/** One move for me and one for Otto. */
async function exchange(page: Page, uci: string) {
  await myMove(page)
  const before = (await stored(page)).p.game!.moves.length
  await move(page, uci)
  await expect.poll(async () => (await stored(page)).p.game!.moves.length).toBe(before + 2)
}

test('the published app starts, plays and works without a network', async ({ page, context }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`))

  await page.goto('./')
  await expect(page).toHaveTitle('Eighth Rank')
  // The Home Screen step, my rating and the introduction, then the first puzzle.
  const count = page.locator('.top-count')
  await expect(async () => {
    if (!(await count.isVisible())) await press(page)
    await expect(count).toHaveText('1/24', { timeout: 1_000 })
  }).toPass()
  for (let i = 1; i <= 24; i++) {
    await expect(count).toHaveText(`${i}/24`)
    await expect(button(page)).toHaveText('I don’t know')
    await press(page)
    await expect(page.locator('[data-verdict="wrong"]')).toBeVisible()
    await press(page)
  }
  await expect(page.getByRole('heading', { name: 'You’re a Pawn' })).toBeVisible()

  // The engine, started the way the app does it.
  const best = await page.evaluate(
    () =>
      new Promise<string>((ok, no) => {
        const engine = new Worker(new URL('engine/stockfish-19-lite-single.js', document.baseURI))
        engine.onerror = (e) => no(new Error(e.message))
        engine.onmessage = ({ data }) => {
          if (data === 'uciok') {
            engine.postMessage('position fen 6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1')
            engine.postMessage('go depth 8')
          } else if (String(data).startsWith('bestmove')) ok(String(data))
        }
        engine.postMessage('uci')
      }),
  )
  expect(best).toContain('d1d8')

  await press(page)
  await hit(page.locator('nav.tabs a[href="#/play"]'))
  await press(page)
  await myMove(page)
  const mine = (await stored(page)).p.game!.side === 'w' ? ['e2e4', 'g1f3', 'd2d3'] : ['a7a6', 'h7h6', 'g7g6']
  await exchange(page, mine[0])

  // Ready means installed, and installing keeps every file of the app.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  expect(await page.evaluate(() => fetch(`icons/icon.svg?${Date.now()}`).then(() => 'answered', () => 'no network'))).toBe('no network')
  const fen = await board(page).getAttribute('data-fen')
  await page.reload()
  await expect(board(page)).toHaveAttribute('data-fen', fen!)
  await exchange(page, mine[1])
  await page.goto('./#/lesson/p1/reading')
  await expect(page.getByRole('heading', { name: 'See the whole board' })).toBeVisible()
  await expect(button(page)).toBeVisible()
  expect(problems).toEqual([])
})
