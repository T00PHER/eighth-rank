/** The board itself, with its animations on: quick taps, dragging and promoting, by finger and by mouse. */
import { expect, test, type Page } from '@playwright/test'
import type { PuzzleItem } from '../../src/lib/progress'
import { hit, myMove, square, start, tapSquare } from './driver'
import { stored, tested, THREATENED } from './states'

const isPhone = (page: Page) => page.viewportSize()!.width < 700
/** A tap or a click right now, wherever things are, the way a person does it. */
const hitAt = (page: Page, { x, y }: { x: number; y: number }) => (isPhone(page) ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
const played = async (page: Page) => {
  const { last } = (await stored(page)).p.placement!.current!.run
  return last && 'move' in last && last.move
}

const middle = async (page: Page, sq: string) => {
  const b = (await square(page, sq).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test('taking back at once, on a piece that is still sliding, counts @mac', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page, await tested(THREATENED), '#/placement')
  const [mine, theirs] = [await middle(page, 'g7'), await middle(page, 'h6')]
  // White's rook slides to h6. I pick up my pawn, and take the rook just before it stops.
  await page.waitForFunction(() => document.querySelector('.board.active [data-piece="wR"][style*="transition"]'), null, { polling: 'raf' })
  await hitAt(page, mine)
  await page.waitForFunction(
    ({ x, y }) => {
      const rook = document.querySelector('.board [data-piece="wR"][style*="transition"]')?.getBoundingClientRect()
      return !rook || (rook.top < y && rook.bottom > y && rook.left < x && rook.right > x)
    },
    theirs,
    { polling: 'raf' },
  )
  await hitAt(page, theirs)
  await expect.poll(() => played(page)).toBe('g7h6')
})

test('a piece can be dragged to its square @mac', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page, await tested(THREATENED), '#/placement')
  await myMove(page)
  await page.waitForTimeout(300)
  const [from, to] = [await middle(page, 'g7'), await middle(page, 'h6')]
  const path = [0.25, 0.5, 0.75, 1].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))
  if (isPhone(page)) {
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (const p of path) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] })
      await page.waitForTimeout(30)
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (const p of path) await page.mouse.move(p.x, p.y, { steps: 3 })
    await page.mouse.up()
  }
  await expect.poll(() => played(page)).toBe('g7h6')
})

/** Black has just played b2, and White's pawn goes through on g8. */
const PROMOTION: PuzzleItem = {
  type: 'puzzle',
  id: 'Eaw2J',
  fen: '7K/2p2kPP/8/8/8/1p6/8/6r1 b - - 0 57',
  moves: ['b3b2', 'g7g8q', 'g1g8', 'h7g8q'],
  rating: 455,
  skill: 'endgame',
  theme: 'promotion',
  themes: ['promotion'],
}

test('a pawn on the last row asks what it becomes, and tapping elsewhere takes the move back @mac', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page, await tested(PROMOTION), '#/placement')
  await myMove(page)
  const choice = page.getByRole('dialog', { name: 'Promote to' })
  await tapSquare(page, 'g7')
  await tapSquare(page, 'g8')
  await expect(choice.getByRole('button')).toHaveCount(4)
  await hitAt(page, await middle(page, 'c3'))
  await expect(choice).toHaveCount(0)
  await tapSquare(page, 'g7')
  await tapSquare(page, 'g8')
  await hit(choice.getByRole('button', { name: 'queen' }))
  await expect.poll(() => played(page)).toBe('g7g8q')
})
