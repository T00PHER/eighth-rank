/**
 * npm run saves
 *
 * Writes tests/saves/<version>.json: progress exactly as this version of the app saves it, with at
 * least one state for everything it can hold. Tests open these files with every later version and
 * check that nothing gets lost. Files of earlier versions never change: phones still hold such saves.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { SAVE_VERSION } from '../src/lib/progress'
import { scenes } from '../tests/e2e/scenes'

/** Everything a save says something about: each field, and each value that decides what's on the screen. */
function facts(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.length ? value.flatMap((v) => facts(v, `${path}[]`)) : [`${path}[] empty`]
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) =>
      // Ids aren't fields: what matters about lesson p2 is the same for p3.
      facts(v, `${path}.${/^(lessons|asked|misses|sets|checkpoints|refreshedAt|exams|examUnlocked|skills)$/.test(path.split('.').at(-1)!) ? '*' : k}`),
    )
  const word = typeof value === 'string' && /\.(phase|type|drill|kind|result|how|rank|side|color)$/.test(path)
  return [word || value === null || typeof value === 'boolean' ? `${path} ${value}` : path]
}

const left = (await scenes()).map(({ name, hash, state }) => ({ name, hash, state, facts: new Set(facts(state)) }))
const all = new Set(left.flatMap((s) => [...s.facts]))
const kept: typeof left = []
while (all.size) {
  // The state that says the most that no other one has said yet.
  left.sort((a, b) => [...b.facts].filter((f) => all.has(f)).length - [...a.facts].filter((f) => all.has(f)).length)
  const best = left.shift()!
  for (const f of best.facts) all.delete(f)
  kept.push(best)
}
mkdirSync(new URL('../tests/saves/', import.meta.url), { recursive: true })
const file = new URL(`../tests/saves/${SAVE_VERSION}.json`, import.meta.url)
const text = `[\n${kept.map(({ name, hash, state }) => JSON.stringify({ name, hash, state })).join(',\n')}\n]\n`
writeFileSync(file, text)
console.log(`${kept.length} states, ${Math.round(text.length / 1024)} KB, in tests/saves/${SAVE_VERSION}.json: ${kept.map((s) => s.name).join(', ')}`)
