/**
 * npm run puzzles [-- --file <a local copy>]
 *
 * Builds public/puzzles from the Lichess puzzle database (CC0, about 6 million rated puzzles).
 * About 150 puzzles for each skill in each 100-point band, in small files that the app keeps for
 * offline use. Another few thousand go to .cache/drill-pool.json, the boards `npm run drills`
 * builds from. A puzzle behind a drill never shows up as a puzzle too, because the drill gives
 * the answer away. That holds in either order: this leaves out the drills already built.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { PUZZLE_SET, SKILLS } from '../src/config'
import type { DrillItem } from '../src/lib/progress'
import type { PuzzleIndex, Row } from '../src/lib/puzzles'
import { CACHE, download, fileUnder, isPlayable, linesOf, practiced, readRow, Sample, toRow, type LichessRow } from './lib/lichess'
import { sourcePuzzles } from './lib/source'

const given = process.argv.indexOf('--file')
const file = given > 0 ? process.argv[given + 1] : await download()
const { maxDeviation, minPopularity, minPlays, perBand, bandSize, minRating, maxRating, lessonThemes, perLessonTheme } =
  PUZZLE_SET

/** Room each file holds back for a lesson theme: more in the skill the theme belongs to. */
const reserve = (skill: string, theme: string) =>
  SKILLS.find((s) => s.id === skill)!.themes.includes(theme) ? perLessonTheme : Math.round(perLessonTheme / 4)

const DRILL_POOL = { maxRating: 1600, perSkill: 5000 }

// One sample per skill, band and minimum number of plays, and the same for each lesson theme.
// Under 700, nearly every safety puzzle on Lichess is a mate in one. Those only fill the gaps.
const samples = new Map<string, Sample>()
const put = (key: string, size: number, row: LichessRow) => {
  let s = samples.get(key)
  if (!s) samples.set(key, (s = new Sample(size)))
  s.add(row)
}

const inLessons = sourcePuzzles()
const drills = new URL('../public/drills/', import.meta.url)
const inDrills = new Set(
  (existsSync(drills) ? readdirSync(drills) : []).flatMap((f) =>
    (JSON.parse(readFileSync(new URL(f, drills), 'utf8')) as DrillItem[]).map((d) => d.id.slice(d.drill.length + 1)),
  ),
)
let read = 0
let kept = 0
const started = Date.now()
for await (const line of linesOf(file)) {
  const row = readRow(line)
  if (!row) continue
  read++
  if (row.deviation > maxDeviation || row.popularity < minPopularity) continue
  // A puzzle that a lesson explains would give itself away.
  if (inLessons.has(row.id)) continue
  if (row.rating < minRating || row.rating >= maxRating) continue
  const skill = fileUnder(row.themes)
  if (!skill) continue
  kept++
  const band = Math.floor(row.rating / bandSize) * bandSize
  const spare = skill === 'safety' && row.themes.includes('mate')
  if (row.rating < DRILL_POOL.maxRating) put(`drills/${skill}`, DRILL_POOL.perSkill, row)
  if (inDrills.has(row.id)) continue
  minPlays.forEach((plays, level) => {
    if (row.plays < plays) return
    put(`${skill}-${band}/${level}${spare ? '/spare' : ''}`, perBand, row)
    for (const t of lessonThemes)
      if (practiced(row.themes).includes(t)) put(`${skill}-${band}/${level}/${t}`, perLessonTheme, row)
  })
}
if (!read) throw new Error('No puzzles in that file.')

const out = new URL('../public/puzzles/', import.meta.url)
mkdirSync(out, { recursive: true })
for (const old of readdirSync(out)) rmSync(new URL(old, out))

/** The first level that fills the need: fewer plays only when a band runs short. */
const fill = (key: string, need: number, only = '') => {
  for (let level = 0; level < minPlays.length; level++) {
    const rows = samples.get(`${key}/${level}${only && '/' + only}`)?.take() ?? []
    if (rows.length >= need || level === minPlays.length - 1) return { rows, level }
  }
  return { rows: [], level: 0 }
}

const used = new Set<string>()
const index: PuzzleIndex = { source: new Date(statSync(file).mtime).toISOString().slice(0, 10), total: 0, files: {}, themes: {} }
const short: string[] = []
for (const skill of SKILLS)
  for (let band = minRating; band < maxRating; band += bandSize) {
    const key = `${skill.id}-${band}`
    const chosen = new Map<string, LichessRow>()
    for (const t of lessonThemes)
      for (const r of fill(key, reserve(skill.id, t), t).rows.slice(0, reserve(skill.id, t)))
        if (isPlayable(r)) chosen.set(r.id, r)
    const { rows, level } = fill(key, perBand)
    for (const r of [...rows, ...fill(key, perBand, 'spare').rows])
      if (chosen.size < perBand && isPlayable(r)) chosen.set(r.id, r)
    if (!chosen.size) continue
    if (level > 0) short.push(`${key} (${chosen.size}, ${minPlays[level]}+ plays)`)
    const list: Row[] = [...chosen.values()].sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id)).map(toRow)
    writeFileSync(new URL(`${key}.json`, out), JSON.stringify(list))
    for (const [id] of list) used.add(id)
    index.files[key] = list.length
    index.total += list.length
    for (const t of lessonThemes) {
      const n = list.filter((r) => r[4].split(' ').includes(t)).length
      if (n) (index.themes[t] ??= {})[key] = n
    }
  }
writeFileSync(new URL('index.json', out), JSON.stringify(index))

const pool = SKILLS.flatMap((s) => samples.get(`drills/${s.id}`)?.take() ?? []).filter((r) => !used.has(r.id) && isPlayable(r))
writeFileSync(`${CACHE}drill-pool.json`, JSON.stringify(pool.map((r): Row => [r.id, r.fen, r.moves, r.rating, r.themes.join(' ')])))

console.log(`Read ${read.toLocaleString('en')} puzzles in ${Math.round((Date.now() - started) / 1000)}s; ${kept.toLocaleString('en')} fit the rules.`)
console.log(`Kept ${index.total.toLocaleString('en')} in ${Object.keys(index.files).length} files.`)
console.log(`Set aside ${pool.length.toLocaleString('en')} for the drills.`)
for (const t of lessonThemes) console.log(`  ${t}: ${Object.values(index.themes[t] ?? {}).reduce((a, b) => a + b, 0)}`)
if (short.length) console.log(`Bands that needed fewer plays: ${short.join(', ')}`)
