/**
 * The whole app with the network off. Each test puts the built files on a plain static host, in a
 * subfolder the way GitHub Pages does it, opens the app once, and then shuts the host down.
 */
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { writtenLessons } from '../../src/content/catalog'
import { legalUci } from '../../src/lib/chess'
import type { State } from '../../src/lib/progress'
import { movesToFind } from '../../src/lib/solve'
import { answer, asked, board, button, checkmate, hit, move, myMove, press, readAll, solve, start, tapSquare } from './driver'
import { brandNew, lessonFile, PHONE, stored, upTo } from './states'

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
const DIST = new URL('../../dist/', import.meta.url).pathname
const FOLDER = '/eighth-rank/'

/** Hands out the files in dist under one folder, and nothing else. */
async function host() {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname)
    const file = path.startsWith(FOLDER) ? normalize(join(DIST, path.slice(FOLDER.length) || 'index.html')) : ''
    try {
      if (!file.startsWith(DIST)) throw new Error('outside')
      const body = await readFile(file)
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const { port } = server.address() as { port: number }
  return {
    url: `http://127.0.0.1:${port}${FOLDER}`,
    close: () =>
      new Promise<void>((ok) => {
        server.close(() => ok())
        server.closeAllConnections()
      }),
  }
}

/** Opens the app once with the network on, then takes the network away for good. */
async function away(browser: Browser, s: State, hash: string): Promise<Page> {
  const { url, close } = await host()
  const context = await browser.newContext({
    baseURL: url,
    viewport: { width: PHONE.width, height: PHONE.height },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'allow',
  })
  const page = await context.newPage()
  await start(page, s, hash)
  // Ready means installed, and installing keeps every file of the app.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await close()
  await context.setOffline(true)
  await page.reload()
  await expect(button(page)).toBeVisible()
  expect(await page.evaluate(() => fetch(`icons/icon.svg?${Date.now()}`).then(() => 'answered', () => 'no network'))).toBe('no network')
  return page
}

/** Takes the placement test. `answer` says what to do with each puzzle. */
async function takeTest(page: Page, answer: (i: number, rating: number) => 'right' | 'wrong' | 'pass') {
  await page.getByRole('textbox').fill('500')
  await press(page)
  await press(page)
  for (let i = 0; i < 24; i++) {
    const current = async () => (await stored(page)).p.placement!.current
    await expect.poll(async () => (await stored(page)).p.placement!.answers.length).toBe(i)
    await expect.poll(async () => !!(await current())).toBe(true)
    const { item } = (await current())!
    const how = answer(i, item.rating)
    if (how === 'pass') {
      await myMove(page)
      await press(page)
      continue
    }
    for (let n = 0; n < movesToFind(item); n++) {
      // A wrong move can let the opponent end the game, and then only the button is left.
      await expect(page.locator('.board.active').or(page.getByRole('button', { name: 'Next puzzle' })).first()).toBeVisible({ timeout: 15_000 })
      if (await page.getByRole('button', { name: 'Next puzzle' }).count()) {
        await press(page)
        break
      }
      const fen = (await board(page).getAttribute('data-fen'))!
      const right = item.moves[1 + 2 * n]
      // Sometimes the only legal move is the right one, and the next one can be wrong instead.
      const legal = legalUci(fen)
      const other = legal.find((m) => m !== right && m.length === 4) ?? legal[0]
      await move(page, how === 'right' ? right : other)
      // Off the solution the app's own engine answers, and I keep going until my moves are used up.
      await expect.poll(async () => (await current())?.item.id !== item.id || (await current())!.played.length === 2 * (n + 1)).toBe(true)
      if ((await current())?.item.id !== item.id) break
    }
  }
}

const untested = () => {
  const s = brandNew()
  s.p.install = 'done'
  return s
}

test('offline: the placement test, with hits, misses and passes', async ({ browser }) => {
  test.setTimeout(120_000)
  const page = await away(browser, untested(), '#/placement')
  // Someone who solves everything under 800 and nothing above it.
  await takeTest(page, (i, rating) => (rating < 800 ? 'right' : i % 2 ? 'wrong' : 'pass'))
  await expect(page.getByRole('heading', { name: 'You’re a Pawn' })).toBeVisible()
  const { p } = await stored(page)
  expect(p.placement!.result!.rank).toBe(p.rank)
  expect(p.placedAt).toBeTruthy()
})

test('offline: a perfect placement test asks about the lessons it would skip', async ({ browser }) => {
  test.setTimeout(120_000)
  const page = await away(browser, untested(), '#/placement')
  await takeTest(page, () => 'right')
  await expect(page.getByText('Lessons you’d skip')).toBeVisible()
  const { p } = await stored(page)
  expect(p.placement!.check!.length).toBe(14)
  for (const [i, c] of p.placement!.check!.entries()) {
    const lesson = await lessonFile(c.lesson)
    const q = lesson.concepts.flatMap((x) => x.questions).find((x) => x.id === c.question)!
    await expect(page.getByText(`${i + 1}/14`)).toBeVisible()
    if (q.kind === 'choice') {
      await hit(page.getByRole('radio', { name: q.options[0], exact: true }))
      await press(page)
    } else if (q.kind === 'tap') {
      for (const sq of q.answer) await tapSquare(page, sq)
      await press(page)
    } else {
      await myMove(page)
      await move(page, q.accept[0])
    }
    await expect.poll(async () => (await stored(page)).p.placement!.check!.filter((x) => x.right !== undefined).length).toBe(i + 1)
  }
  // With 500 on chess.com, one rank up is as far as it goes.
  await expect(page.getByRole('heading', { name: 'You’re a Knight' })).toBeVisible()
  const after = (await stored(page)).p
  expect(Object.values(after.lessons).filter((l) => l.testedOutAt).length).toBe(7)
})

for (const { id, title } of writtenLessons())
  test(`offline: all four stages of “${title}”`, async ({ browser }) => {
    test.setTimeout(180_000)
    const lesson = await lessonFile(id)
    // From lesson 4 on my weakest skill picks what's next, so this puts the lesson first in line.
    const state = upTo(id)
    state.p.firstUp = [id]
    const page = await away(browser, state, `#/lesson/${id}/reading`)
    const mine = async () => (await stored(page)).p.lessons[id]

    await readAll(page)
    await press(page)
    for (let i = 0; i < 5; i++) {
      await expect.poll(async () => (await mine()).gate?.phase).toBe('ask')
      const { question } = await asked(page, lesson)
      if (question.kind === 'play') await myMove(page)
      await answer(page, question, true)
      await press(page)
    }
    expect((await mine()).passedAt).toBeTruthy()
    await press(page)

    for (const [at, g] of lesson.guided.entries()) {
      for (const [step, { accept }] of g.steps.entries()) {
        await myMove(page)
        await move(page, accept[0])
        await expect(page.locator('[data-verdict="right"]')).toBeVisible()
        const { guided } = await mine()
        expect([guided!.at, guided!.run.step]).toEqual([at, step])
        await press(page)
      }
    }
    for (const _ of lesson.playouts ?? []) {
      await checkmate(page, async () => (await mine()).guided?.run.phase === 'solved')
      await press(page)
    }
    expect((await mine()).guidedDoneAt).toBeTruthy()
    await press(page)

    const set = `practice:${id}`
    for (let i = 1; i <= 10; i++) {
      await expect.poll(async () => (await stored(page)).p.sets[set]?.items.length, { timeout: 10_000 }).toBe(i)
      await solve(page, set)
      await press(page)
    }
    await expect(page.getByRole('heading', { name: `Lesson finished: ${title}` })).toBeVisible()
    expect((await mine()).doneAt).toBeTruthy()
  })

test('offline: Settings still shows every license', async ({ browser }) => {
  const page = await away(browser, upTo('p3'), '#/about')
  await hit(page.getByText('Every license in this app'))
  const text = page.locator('.licenses pre')
  for (const name of ['react-chessboard', 'chess.js', 'dexie', 'figtree', 'literata', 'workbox-core']) await expect(text).toContainText(name)
  await expect(text).toContainText('GNU GENERAL PUBLIC LICENSE')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
