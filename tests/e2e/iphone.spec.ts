/**
 * The top of the screen on an iPhone. iOS 26 and later blur a strip there, down to 43px below the
 * status bar, in an app that was added to the Home Screen while its status bar was see-through.
 */
import { expect, test, type Page } from '@playwright/test'
import { scenes } from './scenes'
import { PHONE, safeAreas, swap } from './states'
import { start } from './driver'

const BLURRED = PHONE.top + 43

/** The highest text or icon, and whether iOS finds the bar it colors the status bar after. */
const look = (page: Page) =>
  page.evaluate(() => {
    scrollTo(0, 0)
    let top = Infinity
    let what = ''
    const see = (r: DOMRect, name: string) => {
      if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < top) [top, what] = [r.top, name]
    }
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (texts.nextNode()) {
      const { currentNode: t } = texts
      if (!t.textContent!.trim() || !t.parentElement!.checkVisibility()) continue
      range.selectNodeContents(t)
      for (const r of range.getClientRects()) see(r, t.textContent!.trim())
    }
    for (const e of document.querySelectorAll('svg, img, .bar, .board')) see(e.getBoundingClientRect(), e.outerHTML.slice(0, 80))
    // iOS looks 4px down in the middle, and also sees what taps go through.
    const bar = document.querySelector<HTMLElement>('.status-bar')!
    bar.style.pointerEvents = 'auto'
    const found = document.elementFromPoint(innerWidth / 2, 4) === bar
    bar.style.pointerEvents = ''
    return { top: Math.floor(top), what, found }
  })

test('nothing stands in the strip iOS blurs, on any screen', async ({ page }) => {
  test.setTimeout(120_000)
  const all = (await scenes()).filter((s) => !s.full)
  expect(all.length).toBeGreaterThan(80)
  await start(page, all[0].state, all[0].hash)
  await expect(page.locator('h1')).toBeVisible()
  const bad: string[] = []
  for (const scene of all) {
    await swap(page, scene.state, scene.hash)
    const { top, what, found } = await look(page)
    // Nothing at all means the screen wasn't there yet.
    if (!(top >= BLURRED && top < PHONE.height)) bad.push(`${scene.name}: “${what}” starts at ${top}`)
    if (!found) bad.push(`${scene.name}: something covers the bar at the top`)
  }
  expect(bad).toEqual([])
})

test('an app added since then starts right below its status bar', async ({ page }) => {
  const [home] = await scenes()
  await start(page, home.state, home.hash)
  await expect(page.locator('h1')).toBeVisible()
  const before = await look(page)
  // There iOS draws the status bar above the page, so the page is shorter and has no top inset.
  await page.setViewportSize({ width: PHONE.width, height: PHONE.height - PHONE.top })
  await safeAreas(page, { top: 0, bottom: PHONE.bottom })
  const { top, found } = await look(page)
  expect(before.top - top).toBe(PHONE.top + 36)
  expect(found).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
})
