/** Finding my way around: every card and tab leads where it says, and nothing gets in the way. */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { button, hit, start } from './driver'
import { scenes } from './scenes'
import { stored, swap } from './states'

const scene = async (name: string) => (await scenes()).find((s) => s.name === name)!.state
const card = (page: Page, name: string) => page.locator('.home .card').filter({ has: page.getByText(name, { exact: true }) })
const tab = (page: Page, name: string) => page.locator('.tabs').getByText(name, { exact: true })
/** A finger doesn't care that something is marked as disabled. */
const poke = (at: Locator) => at.click({ force: true })

const DOORS = [
  ['Learn', 'Learn', '#/learn'],
  ['Puzzles', 'Puzzles', '#/puzzles'],
  ['Play Otto', 'Play', '#/play'],
  ['Progress', 'Progress', '#/progress'],
] as const

test('before the test, Home shows how far I am, and what’s locked says when it opens @mac', async ({ page }) => {
  const state = await scene('home-test')
  const { answers } = state.p.placement!
  await start(page, state)
  await expect(page.locator('.test-board .done')).toHaveCount(answers.length)
  await expect(page.locator('.test-board .done svg')).toHaveCount(answers.filter((a) => a.right).length)
  await expect(page.locator('.test-card')).toContainText(`Puzzle ${answers.length + 1} of 24`)

  const note = page.getByRole('status')
  for (const [name, short] of DOORS) {
    for (const at of [card(page, name), tab(page, short)]) {
      await expect(note).toBeEmpty()
      await poke(at)
      await expect(note).toHaveText('That opens after the placement test.')
      expect(await page.evaluate(() => location.hash)).toMatch(/^(#\/)?$/)
      await swap(page, state, '#/about')
      await page.evaluate(() => void (location.hash = '#/'))
    }
  }
  await poke(tab(page, 'Learn'))
  await expect(note).not.toBeEmpty()
  await expect(note).toBeEmpty()

  await hit(page.locator('.test-card'))
  await expect(page.locator('.board')).toBeVisible()
  expect(await page.evaluate(() => location.hash)).toBe('#/placement')
})

test('after it, every card and tab leads where it says @mac', async ({ page }) => {
  await start(page, await scene('home-midway'))
  for (const [name, short, hash] of DOORS) {
    for (const at of [card(page, name), tab(page, short)]) {
      await hit(at)
      await expect(page.locator('.tabs .on')).toHaveText(short)
      expect(await page.evaluate(() => location.hash)).toBe(hash)
      await hit(tab(page, 'Home'))
      await expect(page.locator('.home')).toBeVisible()
    }
  }
  // The big picture and the big button do the same thing.
  for (const at of [page.locator('.lead'), button(page)]) {
    await hit(at)
    await expect(page.locator('.board')).toBeVisible()
    expect(await page.evaluate(() => location.hash)).toBe('#/lesson/p3/questions')
    await page.evaluate(() => void (location.hash = '#/'))
  }
})

test('a game in progress opens from its card', async ({ page }) => {
  await start(page, await scene('home-playing'))
  await expect(card(page, 'Play Otto')).toContainText('Back to your game')
  await hit(card(page, 'Play Otto'))
  await expect(page.locator('.board')).toBeVisible()
  expect(await page.evaluate(() => location.hash)).toBe('#/game')
})

test('an open exam carries the one white badge on Home @mac', async ({ page }) => {
  const badges = page.locator('.home .needs')
  await start(page, await scene('exam-home'))
  await expect(badges).toHaveText(['Open'])
  await expect(page.locator('.lead')).toContainText('Promotion examOpen')
  await expect(card(page, 'Learn')).toContainText('The exam is open')

  // While something else comes first the badge stands on my path, also when the rating dips again.
  await swap(page, await scene('exam-later'), '#/')
  await expect(page.locator('.lead')).toContainText('Puzzles you missed')
  await expect(badges).toHaveText(['Open'])
  await expect(card(page, 'Learn')).toContainText('Promotion examOpen')
  await expect(card(page, 'Progress')).not.toContainText('points to')
  await swap(page, await scene('exam-later'), '#/learn')
  await expect(page.getByRole('button', { name: 'Promotion exam Open' })).toBeVisible()

  // Failed: it opens again after some practice.
  await swap(page, await scene('exam-owed'), '#/')
  await expect(card(page, 'Learn')).toContainText('Practice, then the exam again')
  await expect(badges).toHaveCount(0)
  await swap(page, await scene('home-midway'), '#/')
  await expect(badges).toHaveCount(0)
})

test('I tick the real game myself', async ({ page }) => {
  await start(page, await scene('home-midway'))
  const row = page.getByRole('button', { name: /Play a real game/ })
  await expect(page.locator('.today-squares .done')).toHaveCount(0)
  await hit(row)
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.today-squares .done')).toHaveCount(1)
  expect((await stored(page)).p.today!.done).toEqual(['game'])
  await hit(row)
  await expect(page.locator('.today-squares .done')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Play on chess.com' })).toHaveAttribute('href', /^https:\/\/www\.chess\.com\//)
})

const TABS = ['home-test', 'home-review', 'home-playing', 'exam-home', 'exam-later', 'puzzles', 'play-games', 'learn', 'progress']

test('on any phone the tabs fit the screen and never scroll sideways', async ({ page }) => {
  await start(page, await scene('home-test'))
  const all = await scenes()
  const bad: string[] = []
  for (const [width, height] of [[320, 568], [375, 667], [402, 874], [440, 956]]) {
    await page.setViewportSize({ width, height })
    for (const name of TABS) {
      const s = all.find((x) => x.name === name)!
      await swap(page, s.state, s.hash)
      const found = await page.evaluate(() => {
        const out: string[] = []
        if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide')
        for (const e of document.querySelectorAll('main, main *'))
          if (e.scrollWidth > e.clientWidth && /auto|scroll/.test(getComputedStyle(e).overflowX)) out.push(`${e.className} scrolls sideways`)
        // Every word and icon stays inside its card, or inside the screen's margins.
        const range = document.createRange()
        const texts = document.createTreeWalker(document.querySelector('.shell')!, NodeFilter.SHOW_TEXT)
        while (texts.nextNode()) {
          const t = texts.currentNode
          const box = t.parentElement!.closest('.card, .door, .tabs a, .dock, main')!.getBoundingClientRect()
          range.selectNodeContents(t)
          for (const r of range.getClientRects())
            if (r.width > 1 && (r.left < box.left - 1 || r.right > box.right + 1)) out.push(`“${t.textContent}” sticks out of its box`)
        }
        return out
      })
      bad.push(...found.map((f) => `${name} at ${width}: ${f}`))
    }
  }
  expect(bad).toEqual([])
})

test('nothing shows through the big button and the tabs while a page scrolls under them', async ({ page }) => {
  // A small phone, where more of each page starts out below the button.
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page, await scene('home-test'))
  const all = await scenes()
  for (const name of TABS) {
    const s = all.find((x) => x.name === name)!
    await swap(page, s.state, s.hash)
    const box = (await button(page).boundingBox())!
    const clip = { x: 0, y: box.y, width: 320, height: 568 - box.y }
    const looks = new Set<string>()
    const tall = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    for (let y = 0; y <= Math.min(tall, 900); y += 60) {
      await page.evaluate((to) => scrollTo(0, to), y)
      looks.add((await page.screenshot({ clip })).toString('base64'))
    }
    expect(looks.size, `${name} shows through`).toBe(1)
  }
})
