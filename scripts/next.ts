/**
 * npm run next [-- <export file>]
 *
 * Reads a progress file exported from the app and says where I stand: my rank, my skills from
 * weakest to strongest, what keeps going wrong, and which seven lessons to write next.
 * Without a file it takes the newest eighth-rank-*.json in this folder or in Downloads.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { RANKS, SKILLS, type RankId, type SkillId } from '../src/config'
import { CATALOG, isLesson, lessonEntry, THEME_NAMES } from '../src/content/catalog'
import type { LessonEntry } from '../src/content/types'
import { readBackup } from '../src/lib/backup'
import { lessonsDone, rankIndex, rankInfo, skillName, skillsByRating, triesIn } from '../src/lib/path'
import type { State } from '../src/lib/progress'

/** The first column, from my rank up, that still has lessons to write. */
export function nextColumn(rank: RankId): { rank: RankId; column: number; lessons: LessonEntry[]; topics: string[] } | null {
  for (const { id } of RANKS.slice(rankIndex(rank))) {
    const { columns, topics = [] } = CATALOG[id]
    const column = columns.findIndex((c) => !c.length || c.some((l) => !l.written))
    if (column >= 0) return { rank: id, column, lessons: columns[column].filter((l) => !l.written), topics: columns[column].length ? [] : topics }
  }
  return null
}

/** Lessons that cover my weakest skills first. */
export function inOrder(lessons: LessonEntry[], weakest: SkillId[]) {
  const place = (l: LessonEntry) => weakest.indexOf(l.skills[0])
  return [...lessons].sort((a, b) => place(a) - place(b))
}

const share = (list: { right: boolean }[]) => `${list.filter((a) => a.right).length} of ${list.length}`

export function report(s: State): string {
  const { p } = s
  const weakest = skillsByRating(p)
  const out = [
    `Rank: ${rankInfo(p.rank).name}. Rating: ${Math.round(p.ratings.overall.r)} (give or take ${Math.round(p.ratings.overall.sd)})${p.ratings.early ? ', an early estimate' : ''}. Chess.com rapid at the start: ${p.chesscom ?? 'not given'}.`,
    `Lessons finished: ${lessonsDone(p)}. Games against the opponent: ${p.games.length}${p.games.length ? ` (${p.games.filter((g) => g.result === 'win').length} won)` : ''}.`,
    '',
    'Skills, weakest first:',
    ...weakest.map((id) => {
      const tries = triesIn(s, id)
      return `  ${skillName(id).padEnd(15)} ${String(Math.round(p.ratings.skills[id].r)).padStart(4)}   ${tries.length ? `${share(tries.slice(-20))} right lately, ${tries.length} tries` : 'no puzzles since the placement test'}`
    }),
  ]

  const themes = new Map<string, { right: boolean }[]>()
  for (const a of s.attempts) if (a.theme && a.where !== 'placement') themes.set(a.theme, [...(themes.get(a.theme) ?? []), a])
  const slips = [...themes]
    .map(([theme, tries]) => ({ theme, tries, rate: tries.filter((a) => a.right).length / tries.length }))
    .filter((t) => t.tries.length >= 5)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 5)
  if (slips.length) out.push('', 'Themes that go wrong most:', ...slips.map((t) => `  ${THEME_NAMES[t.theme]?.name ?? t.theme}: ${share(t.tries)} right`))

  const hard = Object.entries(p.lessons)
    .filter(([id]) => isLesson(id))
    .map(([id, l]) => ({ id, asked: Object.keys(l.asked).length }))
    .filter((l) => l.asked > 7)
    .sort((a, b) => b.asked - a.asked)
  if (hard.length) out.push('', 'Lessons that took the most questions (five is a clean pass):', ...hard.slice(0, 5).map((l) => `  ${lessonEntry(l.id).title}: ${l.asked}`))

  const waiting = new Map<string, number>()
  for (const { item } of p.reviews) {
    const what = item.type === 'puzzle' ? (THEME_NAMES[item.theme]?.name ?? item.theme) : item.type === 'position' ? `positions from ${lessonEntry(item.lesson).title}` : item.type
    waiting.set(what, (waiting.get(what) ?? 0) + 1)
  }
  if (waiting.size) out.push('', `Missed and coming back for review: ${[...waiting].map(([k, n]) => `${n} ${k}`).join(', ')}.`)

  const next = nextColumn(p.rank)
  out.push('')
  if (!next) out.push('Every lesson in the catalog is written.')
  else {
    out.push(`Write next: ${rankInfo(next.rank).name}, column ${next.column + 1} of ${rankInfo(next.rank).columns}.`)
    if (next.lessons.length)
      out.push(
        ...inOrder(next.lessons, weakest).map(
          (l) => `  ${l.id.padEnd(4)} ${l.title} (${l.skills.map(skillName).join(', ')}; themes ${l.skills.flatMap((k) => SKILLS.find((x) => x.id === k)!.themes).join(' ')})`,
        ),
      )
    else out.push(`  No names yet, only topics: ${next.topics.join('; ')}. Choose seven lessons and add them to src/content/catalog.ts.`)
  }
  return out.join('\n')
}

function newest(): string | undefined {
  return [process.cwd(), join(homedir(), 'Downloads')]
    .filter((d) => existsSync(d))
    .flatMap((d) => readdirSync(d).filter((f) => /^eighth-rank-.*\.json$/.test(f)).map((f) => join(d, f)))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] ?? newest()
  if (!file) {
    console.log('No progress file. In the app: Settings (the gear on Home), then Export. Then: npm run next -- <file>')
    process.exit(1)
  }
  console.log(`${file}\n\n${report(readBackup(readFileSync(file, 'utf8'), new Date()))}`)
}
