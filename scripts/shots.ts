/**
 * npm run shots [-- name ...] [--scale 2] [--out folder]
 *
 * Photographs the built app at iPhone and Mac size, starting from saved states. Run
 * `npm run build` first. Names are matched by their beginning: "p2" takes every p2 scene.
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { scenes } from '../tests/e2e/scenes'
import { MAC, open, PHONE, safeAreas } from '../tests/e2e/states'

const args = process.argv.slice(2)
const value = (flag: string) => (args.includes(flag) ? args.splice(args.indexOf(flag), 2)[1] : undefined)
const scale = Number(value('--scale') ?? 1)
const out = resolve(value('--out') ?? '.cache/shots')
mkdirSync(out, { recursive: true })

const all = await scenes()
const wanted = all.filter((s) => !args.length || args.some((a) => s.name.startsWith(a)))
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const url = server.resolvedUrls!.local[0]
const browser = await chromium.launch()

async function shoot(scene: (typeof all)[number]) {
  for (const size of scene.sizes ?? ['phone']) {
    const phone = size === 'phone'
    const context = await browser.newContext({
      baseURL: url,
      viewport: phone ? { width: PHONE.width, height: PHONE.height } : MAC,
      deviceScaleFactor: scale,
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    // tsx names inner functions through a helper the page doesn't have.
    await context.addInitScript('globalThis.__name = (f) => f')
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => console.log(`${scene.name}: page error: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && console.log(`${scene.name}: console: ${m.text()}`))
    if (phone) await safeAreas(page)
    try {
      await open(page, scene.state, scene.hash)
      await page.waitForTimeout(350)
      await scene.act?.(page)
      await page.waitForTimeout(scene.wait ?? 500)
    } catch (e) {
      console.log(`${scene.name}: ${(e as Error).message.split('\n')[0]}`)
    }
    const panel = await page.evaluate(() => {
      const p = document.querySelector('.panel')
      return p ? p.scrollHeight - p.clientHeight : 0
    })
    if (panel > 0) console.log(`${scene.name} (${size}): the coach's text is ${panel}px too tall`)
    await page.screenshot({ path: `${out}/${scene.name}${phone ? '' : '-mac'}.png`, fullPage: scene.full })
    await context.close()
  }
}

// Three at a time.
const queue = [...wanted]
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await shoot(queue.shift()!) }))
await browser.close()
await server.close()
console.log(`${wanted.length} scenes in ${out}`)
