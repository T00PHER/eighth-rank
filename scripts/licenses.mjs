// Puts every license that has to travel with the app into one file. Settings shows it, also offline.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const { packages } = JSON.parse(read('package-lock.json'))
// What the app itself needs, then the tools that leave a part of themselves in the build: the engine and the offline worker.
const needed = Object.keys(packages).filter((path) => path && !packages[path].dev && !packages[path].devOptional && !packages[path].optional)
const tools = ['stockfish', 'vite-plugin-pwa', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'workbox-window']

/** Each text once, with everything that comes under it. */
const texts = new Map()
for (const path of [...needed, ...tools.map((name) => `node_modules/${name}`)]) {
  const files = readdirSync(new URL(path, root)).filter((file) => /^(licen[cs]e|copying|notice)/i.test(file))
  if (!files.length) throw new Error(`${path} has no license file`)
  const text = files.sort().map((file) => read(`${path}/${file}`).trim()).join('\n\n')
  const { name, version } = JSON.parse(read(`${path}/package.json`))
  texts.set(text, [...(texts.get(text) ?? []), `${name} ${version}`])
}

const line = `\n\n${'='.repeat(60)}\n\n`
const intro = `Eighth Rank is under the GNU General Public License, version 3 or later.
The full text is below, under stockfish.

The pieces were drawn by Colin M.L. Burnett (GPL version 2 or later).
Puzzles and games come from the Lichess open database (CC0).`
writeFileSync(new URL('public/licenses.txt', root), [intro, ...[...texts].map(([text, names]) => `${names.join('\n')}\n\n${text}`)].join(line) + '\n')
