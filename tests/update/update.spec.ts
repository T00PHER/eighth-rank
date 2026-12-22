/** An update never loses progress: the real update from the published app, and every old save in the new one. */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { SAVE_VERSION, type Progress } from '../../src/lib/progress'
import { button, press, reopen } from '../e2e/driver'
import { open, PHONE, safeAreas, stored, write } from '../e2e/states'
import { lost, savesOf } from '../saves/saves'

const NEW = fileURLToPath(new URL('../../dist', import.meta.url))
const OLD = process.env.OLD?.replace(/\/$/, '')

type Answer = { status: number; type: string; body: Buffer }
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}
const missing: Answer = { status: 404, type: 'text/plain', body: Buffer.from('Not found') }

/** Reads one file of a build, from a folder or from the web. */
const from = (root: string) => {
  const seen = new Map<string, Promise<Answer>>()
  const read = async (path: string): Promise<Answer> => {
    if (/^https?:/.test(root)) {
      const res = await fetch(`${root}/${path}`)
      return { status: res.status, type: res.headers.get('content-type') ?? '', body: Buffer.from(await res.arrayBuffer()) }
    }
    const file = normalize(join(root, path || 'index.html'))
    if (!file.startsWith(root) || !existsSync(file)) return missing
    return { status: 200, type: TYPES[extname(file)] ?? 'text/plain', body: await readFile(file) }
  }
  return (path: string) => seen.get(path) ?? seen.set(path, read(path)).get(path)!
}
const builds = { old: OLD ? from(OLD) : null, new: from(NEW) }

/** A web host with one address, where a publish swaps the files. */
class Host {
  live = builds.old ?? builds.new
  server: Server
  constructor() {
    this.server = createServer(async (req, res) => {
      const { pathname } = new URL(req.url!, 'http://host')
      const { status, type, body } = pathname.startsWith('/app/') ? await this.live(decodeURIComponent(pathname.slice(5))) : missing
      // GitHub Pages lets browsers keep every file for ten minutes.
      res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600' }).end(body)
    })
  }
  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/app/`
  }
  publish() {
    this.live = builds.new
  }
}

const test = base.extend<{ host: Host }>({
  host: async ({}, use) => {
    const host = new Host()
    await new Promise<void>((ok) => host.server.listen(0, '127.0.0.1', ok))
    await use(host)
    host.server.closeAllConnections()
    host.server.close()
  },
  baseURL: async ({ host }, use) => use(host.url),
})
test.use({ viewport: { width: PHONE.width, height: PHONE.height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })

/** The documents in the browser's database: my progress, and what earlier versions left. */
const documents = (page: Page) =>
  page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))))
    const db = await wait(indexedDB.open('eighth-rank'))
    const all = await wait(db.transaction('docs').objectStore('docs').getAll())
    db.close()
    return Object.fromEntries(all.map((d) => [d.key, d.value]))
  }) as Promise<Record<string, Progress>>

/** What opening the app may change by itself: the day's plan, and the screen it opens on. */
const kept = (before: unknown, after: unknown) => lost(before, after).filter((x) => !/^\.(today|lastRoute)\b/.test(x))

const script = async (page: Page) => (await page.locator('script[type="module"]').first().getAttribute('src'))!.replace(/^\.\//, '')

/** Closes the app, publishes the new version, opens the app twice and presses Update now. */
async function update(page: Page, context: BrowserContext, host: Host) {
  const fresh = /src="\.\/(assets\/[^"]+\.js)"/.exec((await builds.new('')).body.toString())![1]
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  host.publish()
  page = await reopen(context, page)
  await page.locator('#root > *').first().waitFor()
  test.skip((await script(page)) === fresh, 'The published app is already this one.')
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true)
  // The offer waits until I'm out of the question.
  const close = page.getByRole('button', { name: 'Close and go home' })
  if (await close.count()) await close.tap()
  await page.getByRole('button', { name: 'Update now' }).tap()
  await expect.poll(() => script(page).catch(() => '')).toBe(fresh)
  await expect(page.locator('h1').first()).toBeVisible()
  return page
}

test.describe('the update from the published app', () => {
  test.skip(!OLD, 'OLD says where the published app is.')
  test.beforeEach(async () => {
    test.skip((await builds.old!('')).status === 404, 'Nothing is published yet.')
  })

  test('a placement test I left halfway goes on at the same puzzle', async ({ page, context, host }) => {
    const count = page.locator('.top-count')
    await safeAreas(page)
    await page.goto('./')
    // First start: the Home Screen step, my rating, the introduction, then three puzzles.
    await expect(async () => {
      if ((await count.isVisible()) && (await count.textContent()) === '4/24') return
      await press(page)
      await expect(count).toHaveText('4/24', { timeout: 300 })
    }).toPass()
    await expect.poll(async () => !!(await stored(page)).p.placement?.current).toBe(true)
    const before = await stored(page)
    expect(before.p.placement!.answers.length).toBe(3)

    page = await update(page, context, host)
    const after = await stored(page)
    expect(kept(before.p, after.p)).toEqual([])
    expect(after.attempts).toEqual(before.attempts)
    await press(page)
    await expect(page.locator('.top-count')).toHaveText('4/24')
    // And it saves from here on.
    await expect(button(page)).toHaveText('I don’t know')
    await press(page)
    await expect.poll(async () => (await stored(page)).p.placement!.answers.length).toBe(4)
    expect(kept(before.p.placement!.answers, (await stored(page)).p.placement!.answers)).toEqual([])
  })

  test('weeks of progress come along', async ({ page, context, host }) => {
    await safeAreas(page)
    await page.goto('./')
    // The first step I take is the first thing it saves.
    await press(page)
    await expect.poll(async () => (await stored(page)).p?.version).toBeTruthy()
    const { version } = (await stored(page)).p
    const { state } = savesOf(version).find((s) => s.name === 'home-midway')!
    await open(page, state)
    const before = await stored(page)
    expect(kept(state.p, before.p)).toEqual([])
    page = await update(page, context, host)
    await press(page)
    await expect.poll(async () => (await documents(page)).progress.version).toBe(SAVE_VERSION)
    const after = await stored(page)
    expect(kept(state.p, after.p)).toEqual([])
    expect(after.attempts).toEqual(before.attempts)
  })
})

for (let version = 1; version <= SAVE_VERSION; version++)
  test(`every save of version ${version} opens where I left it`, async ({ page, host }) => {
    host.publish()
    page.on('pageerror', (e) => {
      throw e
    })
    await safeAreas(page)
    for (const { name, hash, state } of savesOf(version))
      await test.step(name, async () => {
        // A page of the same site that isn't the app, so the app starts anew each time.
        await page.goto('icons/icon.svg')
        await write(page, state)
        await page.goto(`./${hash}`)
        await expect(page.locator('h1, .coach, [data-main]').first()).toBeVisible()
        // Before the Home Screen step is done, Home leads there.
        expect(await page.evaluate(() => location.hash)).toBe(hash === '#/' && state.p.install === 'todo' ? '#/install' : hash)
        // Opening a lesson or a test saves at once. The other screens save when I change something.
        if (/^#\/(promotion)?$/.test(hash)) {
          await page.evaluate(() => (location.hash = '#/about'))
          for (const on of [!state.p.settings.sound, state.p.settings.sound]) await page.getByRole('switch').setChecked(on)
        }
        await expect.poll(async () => (await documents(page)).progress.version).toBe(SAVE_VERSION)
        const { progress, ...older } = await documents(page)
        expect(kept(state.p, progress)).toEqual([])
        if (version < SAVE_VERSION) expect(older[`version-${version}`]).toEqual(state.p)
        expect((await stored(page)).attempts).toMatchObject(state.attempts)
      })
  })
