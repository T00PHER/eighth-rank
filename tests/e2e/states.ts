/**
 * Saved states to start a test or a screenshot from. They're built with the app's own functions
 * and written straight into the browser's database, so the app itself holds no shortcut.
 */
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { SkillId } from '../../src/config'
import { ALL_LESSONS, lessonsOf } from '../../src/content/catalog'
import type { Lesson } from '../../src/content/types'
import { Chess, toUci } from '../../src/lib/chess'
import { addDays, dayOf } from '../../src/lib/dates'
import { answerExam, continueExam, finishExam, startExam } from '../../src/lib/exam'
import { raiseRank } from '../../src/lib/path'
import { answerCheck, answerPuzzle, drawCheck, estimateNow, settle, startPlacement } from '../../src/lib/placement'
import {
  type Answer,
  freshLesson,
  freshProgress,
  freshRun,
  type Item,
  lessonOf,
  type PastGame,
  type PuzzleItem,
  type Run,
  type Session,
  type State,
} from '../../src/lib/progress'
import { Puzzles } from '../../src/lib/puzzles'
import { answerQuestion, findQuestion, markAsked, startQuestions } from '../../src/lib/questions'
import { seeded } from '../../src/lib/random'
import { chance } from '../../src/lib/rating'
import { startRefresher } from '../../src/lib/refresher'
import { nextNeed, recordFirstTry, serve, startSet, triedIds } from '../../src/lib/sets'
import { planToday } from '../../src/lib/today'

export const lessonFile = async (id: string): Promise<Lesson> => (await import(`../../src/content/lessons/${id}.ts`)).default

const now = () => new Date()
const iso = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86_400_000).toISOString()

/** Nothing done yet, not even the Home Screen step. */
export const brandNew = (): State => ({ p: freshProgress(now()), attempts: [] })

/** Placed at Pawn, with every lesson still ahead. */
export function placed(rating = 742): State {
  const s = brandNew()
  s.p.install = 'done'
  s.p.placedAt = iso(6)
  s.p.chesscom = 500
  s.p.ratings.overall = { r: rating, sd: 90, n: 24 }
  const off: Record<SkillId, number> = { safety: -61, mate: 44, basic: 12, hard: -18, endgame: 23 }
  for (const k of Object.keys(off) as SkillId[]) s.p.ratings.skills[k] = { r: rating + off[k], sd: 120, n: 5 }
  s.p.ratingLog = [{ day: addDays(dayOf(now()), -6), overall: rating }]
  s.p.lastExportAt = iso(2)
  return s
}

/** Marks lessons as finished, in order. */
export function finished(s: State, ids: string[]) {
  ids.forEach((id, i) => {
    const l = (s.p.lessons[id] = freshLesson())
    const at = iso(ids.length - i)
    l.readingSeen = ['done']
    Object.assign(l, { readingDoneAt: at, passedAt: at, guidedDoneAt: at, doneAt: at })
  })
  return s
}

/** On the way to a lesson: everything before it on the path is finished. */
export function upTo(id: string, s = placed()) {
  return finished(s, ALL_LESSONS.filter((l) => l.rank === 'pawn' && l.id < id).map((l) => l.id))
}

export function readingDone(s: State, lesson: Lesson) {
  const l = lessonOf(s.p, lesson.id)
  l.readingSeen = lesson.reading.map((b) => b.id)
  l.readingDoneAt = iso()
  return s
}

/** Puts one question on screen, with or without an answer to it. */
export function atQuestion(s: State, lesson: Lesson, questionId: string, answer?: Answer) {
  readingDone(s, lesson)
  const l = lessonOf(s.p, lesson.id)
  startQuestions(l, lesson, seeded(3))
  const { concept, question } = findQuestion(lesson, questionId)!
  const g = l.gate!
  g.order = [concept.id, ...g.order.filter((c) => c !== concept.id)]
  g.question = questionId
  g.options = question.kind === 'choice' ? question.options.map((_, i) => i) : undefined
  g.phase = 'ask'
  markAsked(l, question, g.options)
  if (answer) answerQuestion(l, lesson, answer, now())
  return s
}

/** Shows a concept's second explanation. */
export function atSecondWay(s: State, lesson: Lesson, conceptId: string) {
  const { concept } = findQuestion(lesson, lesson.concepts.find((c) => c.id === conceptId)!.questions[0].id)!
  atQuestion(s, lesson, concept.questions[0].id)
  const l = lessonOf(s.p, lesson.id)
  l.secondDue = [concept.id]
  l.gate!.phase = 'second'
  return s
}

export function questionsPassed(s: State, lesson: Lesson) {
  readingDone(s, lesson)
  lessonOf(s.p, lesson.id).passedAt = iso()
  return s
}

export function atGuided(s: State, lesson: Lesson, at = 0, run: Partial<Run> = {}) {
  questionsPassed(s, lesson)
  lessonOf(s.p, lesson.id).guided = { at, run: { ...freshRun(), ...run }, results: Array.from({ length: at }, () => true) }
  return s
}

export function atPractice(s: State, lesson: Lesson) {
  questionsPassed(s, lesson)
  lessonOf(s.p, lesson.id).guidedDoneAt = iso()
  return s
}

/** The same puzzle and drill files the app reads. */
export const shelf = new Puzzles(async (path) => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8')))

/** A set with some items behind me and a fresh one on the board. */
export async function inSet(s: State, id: string, done: boolean[] = [], run: Partial<Run> = {}) {
  const rng = seeded(id.length + done.length)
  const set = startSet(s, id, now())
  for (const right of [...done, null]) {
    serve(set, await shelf.fetch(s, nextNeed(s, set), rng))
    if (right !== null) recordFirstTry(s, set, right, now())
  }
  Object.assign(set.run, run)
  return s
}

/** A set with this item on the board. `right` settles my first try at it. */
export function onBoard(s: State, id: string, item: Item, run: Partial<Run> = {}, right?: boolean) {
  const set = startSet(s, id, now())
  serve(set, item)
  Object.assign(set.run, run)
  if (right !== undefined) recordFirstTry(s, set, right, now())
  return s
}

/** The placement test after `n` puzzles, taken by a player of this strength. */
export async function inPlacement(n: number, strength = 760, s = brandNew()) {
  const rng = seeded(11)
  s.p.install = 'done'
  s.p.chesscom = 500
  startPlacement(s.p, now(), rng)
  const pl = s.p.placement!
  pl.phase = 'test'
  const pick = () => shelf.forPlacement(pl.plan[pl.answers.length], estimateNow(pl).mean, triedIds(s), rng)
  while (pl.answers.length < n) {
    const item = await pick()
    answerPuzzle(s, item, rng() < chance(strength, item.rating), now())
  }
  if (n < pl.plan.length) pl.current = { item: await pick(), run: freshRun() }
  return s
}

/** White threatens mate on h7, so almost any quiet move by Black loses on the spot. */
export const THREATENED: PuzzleItem = {
  type: 'puzzle',
  id: 'te0Z7',
  fen: '4rrk1/p1p3p1/2pqPp1p/3p4/8/2PQ3R/PPP3PP/2K1R3 w - - 1 20',
  moves: ['h3h6', 'd6f4', 'c1b1', 'f4h6'],
  rating: 1004,
  skill: 'basic',
  theme: 'fork',
  themes: ['fork'],
}

/** The tenth puzzle of the placement test, asked, or over once `right` says how my try went. */
export async function tested(item: PuzzleItem, run: Partial<Run> = {}, right?: boolean) {
  const s = await inPlacement(9)
  s.p.placement!.current = { item, run: { ...freshRun(), ...run } }
  if (right !== undefined) answerPuzzle(s, item, right, now())
  return s
}

/** The questions from the lessons I'd skip, the first one asked or answered. */
export async function inCheck(option?: number) {
  const s = await inPlacement(24, 2300)
  const lessons = await pawnLessons()
  drawCheck(s, lessons, seeded(5))
  const pl = s.p.placement!
  // One with options, so an answer is just a number.
  const lesson = lessons.find((l) => l.id === pl.check![0].lesson)!
  const q = lesson.concepts.flatMap((c) => c.questions).find((x) => x.kind === 'choice')!
  pl.check![0] = { lesson: lesson.id, question: q.id, options: [2, 0, 1, 3].filter((i) => q.kind === 'choice' && i < q.options.length) }
  if (option !== undefined) answerCheck(pl, lesson, { option })
  return s
}

/** The result of the placement test, settled the way the app does it. */
export async function placementResult(strength = 760) {
  const s = await inPlacement(24, strength)
  settle(s, now())
  return s
}

const pawnIds = lessonsOf('pawn').map((l) => l.id)
const pawnLessons = () => Promise.all(pawnIds.map(lessonFile))

/** All seven Pawn lessons done and the rating high enough: the exam is open. */
export function examReady(s = placed()) {
  finished(s, pawnIds)
  s.p.ratings.overall = { r: 1014, sd: 66, n: 140 }
  s.p.examUnlocked.pawn = iso(1)
  return s
}

/** In the exam: some questions answered, then some puzzles. */
export async function inExam(questions: boolean[], puzzles?: boolean[], s = examReady()) {
  const lessons = await pawnLessons()
  startExam(s, 'pawn', lessons, now(), seeded(5))
  const e = s.p.exams.pawn!
  for (const right of questions) {
    const at = e.questions.find((q) => q.right === undefined)!
    const { question: q } = findQuestion(lessons.find((l) => l.id === at.lesson)!, at.question)!
    const good: Answer = q.kind === 'choice' ? { option: 0 } : q.kind === 'tap' ? { squares: q.answer } : { move: q.accept[0] }
    const bad: Answer = q.kind === 'choice' ? { option: 1 } : q.kind === 'tap' ? { squares: ['a1'] } : { move: 'a1a1' }
    answerExam(e, lessons.find((l) => l.id === at.lesson)!, right ? good : bad)
    continueExam(s, 'pawn', now())
  }
  if (puzzles) await inSet(s, 'exam:pawn', puzzles)
  return s
}

/** A finished exam: failed, with two skills to practice, or passed. */
export async function examOver(passed: boolean) {
  const s = await inExam([true, true, true, true, passed], Array.from({ length: 9 }, (_, i) => passed || i < 5))
  recordFirstTry(s, s.p.sets['exam:pawn'], passed, now())
  finishExam(s, 'pawn', now())
  return s
}

/** Promoted, and the celebration hasn't been shown yet. */
export function promoted(s = examReady()) {
  raiseRank(s.p, 'knight')
  s.p.promotion = 'knight'
  return s
}

/** A skill that slipped: 10 of the last 20 puzzles right, so a refresher is due. */
export async function slipped(s = upTo('p5'), lesson = 'p2') {
  s.attempts = Array.from({ length: 20 }, (_, i) => ({
    at: iso(3 - i / 10),
    day: addDays(dayOf(now()), -1),
    kind: 'puzzle' as const,
    ref: `slip${i}`,
    right: i % 9 < 4,
    where: 'theme:hangingPiece',
    theme: 'hangingPiece',
    skill: 'safety' as const,
    rating: 640,
  }))
  // The refresher goes back to the lesson I passed most recently in that skill.
  lessonOf(s.p, lesson).passedAt = iso()
  return s
}

export async function inRefresher(phase: 'reading' | 'questions') {
  const s = await slipped()
  startRefresher(s, await lessonFile('p2'), seeded(2))
  s.p.refresher!.phase = phase
  return s
}

/** Two weeks of work behind me: sessions, ratings that moved, a streak and some reviews on the way. */
export function busy(s: State) {
  const day = (ago: number) => addDays(dayOf(now()), -ago)
  s.p.ratingLog = [742, 751, 748, 763, 771, 768, 784, 802, 797, 815].map((overall, i) => ({ day: day(11 - i), overall }))
  s.p.ratings.overall = { r: 815, sd: 72, n: 64 }
  s.p.ratings.early = false
  s.p.streak = { count: 9, best: 9, last: day(1), freezes: 1 }
  const line = (ago: number, kind: Session['kind'], title: string, right: number, total: number, theme?: string): Session => ({ at: iso(ago), day: day(ago), kind, title, right, total, theme })
  s.p.sessions = [
    line(8, 'practice', 'See the whole board', 8, 10, 'drill-attacks'),
    line(7, 'questions', 'Is it really free?', 5, 7),
    line(6, 'guided', 'Is it really free?', 6, 8),
    line(5, 'practice', 'Is it really free?', 7, 10, 'hangingPiece'),
    line(3, 'review', 'Review', 4, 5),
    line(1, 'theme', 'Hanging pieces', 8, 10, 'hangingPiece'),
  ]
  s.attempts = Array.from({ length: 46 }, (_, i) => ({
    at: iso(8 - i / 8),
    day: day(Math.max(0, Math.floor(8 - i / 8))),
    kind: 'puzzle' as const,
    ref: `x${i}`,
    right: i % 4 !== 0,
    where: 'theme:hangingPiece',
    theme: 'hangingPiece',
    skill: 'safety' as const,
    rating: 640,
  }))
  return s
}

/** Moves as people write them, turned into the app's own. An illegal one throws. */
const uciOf = (moves: string) => {
  const chess = new Chess()
  return moves.split(' ').map((m) => toUci(chess.move(m)))
}

const game = (n: number, side: 'w' | 'b', level: number, result: PastGame['result'], how: PastGame['how'], moves: string): PastGame => ({
  id: `past${n}`,
  at: iso(n),
  day: addDays(dayOf(now()), -n),
  side,
  level,
  result,
  how,
  moves: uciOf(moves),
})

/** A few games against Otto. A test checks that each one is legal and ends the way it says. */
export function withGames(s: State) {
  s.p.games = [
    game(6, 'w', 1042, 'loss', 'checkmate', 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'),
    game(5, 'b', 952, 'win', 'checkmate', 'd4 Nf6 c4 e5 dxe5 Ng4 Nf3 Nc6 Bf4 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#'),
    game(4, 'w', 1032, 'loss', 'resigned', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3 Nb4 a3 Nxc2+ Kd1 Nxa1 Nxd5 Kd6'),
    game(2, 'b', 962, 'win', 'checkmate', 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#'),
    game(1, 'w', 1022, 'draw', 'stalemate', 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6'),
  ]
  s.p.opponent.level = 1022
  return s
}

/** A game on the board, after these moves. */
export function inGame(s: State, moves: string, side: 'w' | 'b' = 'w') {
  s.p.game = { id: 'now', startedAt: iso(), side, level: 1042, moves: uciOf(moves) }
  return s
}

export const withToday = (s: State) => {
  s.p.today = planToday(s, now())
  return s
}

/** An iPhone with a Dynamic Island and its safe areas, once the app is on the Home Screen. */
export const PHONE = { width: 402, height: 874, top: 62, bottom: 34 }
export const MAC = { width: 1440, height: 900 }

/** Gives the page the iPhone's own safe areas. The app's styles do the rest, as they do on the phone. */
export async function safeAreas(page: Page, { top, bottom } = PHONE as { top: number; bottom: number }) {
  const browser = await page.context().newCDPSession(page)
  await browser.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom } })
}

/** Writes `s` over the browser's saved progress. */
export const write = (page: Page, s: State) =>
  page.evaluate(
    async ({ p, attempts }) => {
      const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))))
      // The same version and tables Dexie makes: its version 1 is the browser's version 10.
      const opening = indexedDB.open('eighth-rank', 10)
      opening.onupgradeneeded = () => {
        opening.result.createObjectStore('docs', { keyPath: 'key' })
        opening.result.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true })
      }
      const db = await wait(opening)
      const t = db.transaction(['docs', 'attempts'], 'readwrite')
      t.objectStore('docs').put({ key: 'progress', value: p })
      t.objectStore('attempts').clear()
      for (const a of attempts) t.objectStore('attempts').add(a)
      await new Promise((ok) => (t.oncomplete = ok))
      db.close()
    },
    { p: s.p as unknown as Record<string, unknown>, attempts: s.attempts as unknown as Record<string, unknown>[] },
  )

/** Swaps the browser's saved progress for `s`, then opens the app at `hash`. */
export async function open(page: Page, s: State, hash = '') {
  // A page on the same site that isn't the app, so nothing else is using the database.
  if (!page.url().startsWith('http')) await page.goto('icons/icon.svg')
  await write(page, s)
  await page.goto(`./${hash}`)
  if (hash) await page.reload()
}

/**
 * Swaps the progress under an open app, the way a second tab does when it saves: the app hears
 * about it and reads again. Much quicker than a reload when there are hundreds of states to see.
 */
export async function swap(page: Page, s: State, hash: string) {
  await write(page, s)
  await page.evaluate(async (h) => {
    const channel = new BroadcastChannel('eighth-rank')
    channel.postMessage('saved')
    channel.close()
    const frame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)))
    // Reading the database takes a few turns; the address changes once the new state is in.
    for (let i = 0; i < 4; i++) await frame()
    if (location.hash !== h) location.hash = h
    for (let i = 0; i < 3; i++) await frame()
  }, hash)
}

/** The progress the browser holds now. */
export const stored = (page: Page) =>
  page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))))
    const db = await wait(indexedDB.open('eighth-rank'))
    const t = db.transaction(['docs', 'attempts'])
    const doc = await wait(t.objectStore('docs').get('progress'))
    const attempts = await wait(t.objectStore('attempts').getAll())
    db.close()
    return { p: doc?.value, attempts } as unknown as State
  })
