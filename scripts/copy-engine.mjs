// Copies the one engine build the app uses out of the npm package (which is over 200 MB).
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

const bin = join(dirname(createRequire(import.meta.url).resolve('stockfish/package.json')), 'bin')
const out = new URL('../public/engine/', import.meta.url)
mkdirSync(out, { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync(join(bin, file), new URL(file, out))
