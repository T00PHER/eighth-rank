/** What a person does in the app: read, tap squares, play moves, press the big button. */
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { Engine } from '../../scripts/lib/engine'
import type { Lesson, Question } from '../../src/content/types'
import { attackedSquares, legalUci, type Square } from '../../src/lib/chess'
import type { DrillItem, State } from '../../src/lib/progress'
import { findQuestion } from '../../src/lib/questions'
import { open, safeAreas, stored } from './states'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 700

/** A finger on the iPhone, the mouse on the Mac. The board hears the two in different ways. */
export const hit = (at: Locator) => (isPhone(at.page()) ? at.tap() : at.click())

export const button = (page: Page) => page.locator('button[data-main]')
export const press = (page: Page) => hit(button(page))
export const board = (page: Page) => page.locator('.board').first()
export const square = (page: Page, sq: string) => board(page).locator(`[data-square="${sq}"]`)
export const tapSquare = (page: Page, sq: string) => hit(square(page, sq))

export async function move(page: Page, uci: string) {
  await tapSquare(page, uci.slice(0, 2))
  await tapSquare(page, uci.slice(2, 4))
  if (uci[4]) await hit(page.getByRole('button', { name: { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[uci[4]], exact: true }))
}

/** Opens the app with this saved state. Page errors fail the test. */
export async function start(page: Page, s: State, hash = '') {
  page.on('pageerror', (e) => {
    throw e
  })
  if (isPhone(page)) await safeAreas(page)
  await open(page, s, hash)
}

/** Closes the app and opens it again, the way iOS does after it has thrown it out of memory. */
export async function reopen(context: BrowserContext, page: Page, hash = '') {
  await page.close()
  const again = await context.newPage()
  if (isPhone(again)) await safeAreas(again)
  await again.goto(`./${hash}`)
  return again
}

/** Scrolls through the whole page, the way reading does. */
export async function readAll(page: Page) {
  for (const block of await page.locator('[data-block]').all()) {
    await block.scrollIntoViewIfNeeded()
    await page.waitForTimeout(60)
  }
  await expect(button(page)).toHaveText(/Answer the questions/)
}

/** The question on the board now. */
export async function asked(page: Page, lesson: Lesson): Promise<{ concept: string; question: Question; options?: number[] }> {
  await expect(page.locator('.coach')).toBeVisible()
  const { p } = await stored(page)
  const g = p.lessons[lesson.id].gate!
  const { concept, question } = findQuestion(lesson, g.question)!
  return { concept: concept.id, question, options: g.options }
}

/** Answers the question on the board, right or wrong. */
export async function answer(page: Page, q: Question, right: boolean) {
  if (q.kind === 'choice') {
    const texts = q.options.map((o) => (typeof o === 'string' ? o : o.text))
    await hit(page.getByRole('radio', { name: right ? texts[0] : texts[1], exact: true }))
    await press(page)
  } else if (q.kind === 'tap') {
    for (const sq of right ? q.answer : [q.answer.includes('a8') ? 'b8' : 'a8']) await tapSquare(page, sq)
    await press(page)
  } else await move(page, right ? q.accept[0] : wrongMove(q))
  await expect(page.locator('[data-verdict]')).toHaveAttribute('data-verdict', right ? 'right' : 'wrong')
}

const wrongMove = (q: Extract<Question, { kind: 'play' }>) => legalUci(q.fen).find((m) => !q.accept.includes(m) && m.length === 4)!

/** Waits until it's my move on the board. */
export const myMove = (page: Page) => expect(page.locator('.board.active').first()).toBeVisible({ timeout: 15_000 })

/** Answers a drill, right. The button stays for whoever called. */
async function drill(page: Page, item: DrillItem) {
  if (item.drill === 'attacks') for (const sq of attackedSquares(item.fen, item.square as Square)) await tapSquare(page, sq)
  else await hit(page.getByRole('radio', { name: item.options!.find((o) => o.right)!.text, exact: true }))
  await press(page)
}

/** Gives checkmate from here with the engine's own moves, while the app's engine defends. */
export async function checkmate(page: Page, over: () => Promise<boolean>) {
  const engine = await new Engine().init()
  try {
    for (let i = 0; i < 40; i++) {
      await expect.poll(async () => (await over()) || (await page.locator('.board.active').count()) > 0, { timeout: 20_000 }).toBe(true)
      if (await over()) return
      const fen = (await board(page).getAttribute('data-fen'))!
      const [best] = await engine.analyse(fen, { depth: 16 })
      await move(page, best.move)
      await expect(board(page)).not.toHaveAttribute('data-fen', fen)
    }
    throw new Error('No checkmate in 40 moves')
  } finally {
    engine.quit()
  }
}

/** Plays the item on the board of this set to its end, with every move right. */
export async function solve(page: Page, id: string) {
  const set = async () => (await stored(page)).p.sets[id]
  const { items, run } = await set()
  const { item } = items[items.length - 1]
  if (item.type === 'drill') await drill(page, item)
  else if (item.type === 'playout') await checkmate(page, async () => (await set()).run.phase !== 'ask')
  else if (item.type === 'puzzle') {
    for (let i = 1 + run.step; i < item.moves.length; i += 2) {
      await myMove(page)
      await move(page, item.moves[i])
      if (i + 2 < item.moves.length) await expect.poll(async () => (await set()).run.step).toBe(i + 1)
    }
  } else throw new Error('No lesson positions in this set')
  await expect(page.locator('[data-verdict="right"]')).toBeVisible({ timeout: 15_000 })
  expect((await set()).run.phase).toBe('solved')
}
