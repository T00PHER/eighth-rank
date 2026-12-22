/** Every screen worth looking at, each with the saved state that leads to it. */
import type { Page } from '@playwright/test'
import { attackedSquares, Chess, toUci, type Square } from '../../src/lib/chess'
import { dayOf } from '../../src/lib/dates'
import { resign } from '../../src/lib/game'
import { lessonOf, type DrillItem, type State } from '../../src/lib/progress'
import {
  atGuided,
  atPractice,
  atQuestion,
  atSecondWay,
  brandNew,
  busy,
  examOver,
  examReady,
  inCheck,
  inExam,
  inGame,
  inPlacement,
  inRefresher,
  inSet,
  lessonFile,
  onBoard,
  placed,
  placementResult,
  promoted,
  readingDone,
  shelf,
  slipped,
  tested,
  THREATENED,
  upTo,
  withGames,
  withToday,
} from './states'

export type Scene = {
  name: string
  state: State
  hash: string
  sizes?: ('phone' | 'mac')[]
  act?: (page: Page) => Promise<unknown>
  wait?: number
  full?: boolean
}

const both: Scene['sizes'] = ['phone', 'mac']

/** The same four looks at every lesson: the page, a question, a miss and the guided lesson. */
async function looksAt(id: string): Promise<Scene[]> {
  const lesson = await lessonFile(id)
  const at = (stage: string) => `#/lesson/${id}/${stage}`
  const questions = lesson.concepts.flatMap((c) => c.questions)
  const play = questions.find((q) => q.kind === 'play' && Object.keys(q.wrong ?? {}).length) ?? questions.find((q) => q.kind === 'play')
  const [san] = play?.kind === 'play' ? Object.keys(play.wrong ?? {}) : []
  const missed = san && play ? toUci(new Chess(play.fen).move(san)) : undefined
  // Begun, because my weakest skill may put another lesson next.
  const begun = upTo(id)
  lessonOf(begun.p, id).readingSeen = [lesson.reading[0].id]
  const list: Scene[] = [
    { name: `${id}-page`, state: begun, hash: at('reading'), full: true },
    { name: `${id}-asked`, state: atQuestion(upTo(id), lesson, questions[0].id), hash: at('questions'), sizes: both },
    { name: `${id}-guided-1`, state: atGuided(upTo(id), lesson, 0), hash: at('guided'), sizes: both },
  ]
  if (play && missed) list.push({ name: `${id}-missed`, state: atQuestion(upTo(id), lesson, play.id, { move: missed }), hash: at('questions'), sizes: both })
  return list
}

/** Every kind of drill: asked, right and missed. */
async function drillScenes(): Promise<Scene[]> {
  const home: Record<DrillItem['drill'], string> = { attacks: 'p1', loses: 'p3', trade: 'p4', opening: 'p6', stalemate: 'p7' }
  const out: Scene[] = []
  for (const [kind, lesson] of Object.entries(home) as [DrillItem['drill'], string][]) {
    const item = await shelf.drill(kind, new Set(), () => 0.37)
    const file = await lessonFile(lesson)
    const id = `practice:${lesson}`
    const hash = `#/lesson/${lesson}/practice`
    const at = (run?: Parameters<typeof onBoard>[3], right?: boolean) => onBoard(atPractice(upTo(lesson), file), id, item, run, right)
    const answers = kind === 'attacks' ? attackedSquares(item.fen, item.square as Square) : []
    const good = kind === 'attacks' ? { squares: answers as string[] } : { option: item.options!.findIndex((o) => o.right) }
    const bad = kind === 'attacks' ? { squares: [...answers.slice(1), 'a1', 'h8'].filter((s) => s !== item.square) } : { option: item.options!.findIndex((o) => !o.right) }
    out.push({ name: `drill-${kind}`, state: at(), hash, sizes: both })
    out.push({ name: `drill-${kind}-right`, state: at({ phase: 'solved', last: good }, true), hash })
    out.push({ name: `drill-${kind}-missed`, state: at({ phase: 'shown', misses: 1, last: bad }, false), hash, sizes: both, wait: 1200 })
  }
  return out
}

/** Puzzles, the tests, the refresher and the promotion. */
async function testScenes(): Promise<Scene[]> {
  const p5 = await lessonFile('p5')
  const p7 = await lessonFile('p7')
  const mates = '#/lesson/p5/practice'
  const inMates = async (...done: boolean[]) => inSet(atPractice(upTo('p5'), p5), 'practice:p5', done)
  const solved = await inMates(true, false, true, true)
  const set = solved.p.sets['practice:p5']
  const { item } = set.items[set.items.length - 1]
  if (item.type !== 'puzzle') throw new Error('expected a puzzle')
  const { run } = set
  Object.assign(run, { phase: 'solved', last: { move: item.moves[1] } })
  const missed = await inMates(true, false, true, true)
  const board = new Chess(item.fen)
  board.move({ from: item.moves[0].slice(0, 2), to: item.moves[0].slice(2, 4), promotion: item.moves[0][4] })
  const wrong = board.moves({ verbose: true }).find((m) => m.san.endsWith('+') && toUci(m) !== item.moves[1]) ?? board.moves({ verbose: true })[0]
  Object.assign(missed.p.sets['practice:p5'].run, { phase: 'wrong', misses: 1, last: { move: toUci(wrong) } })
  // The exam is open, but a review comes first and the rating has dipped below the mark again.
  const later = examReady()
  later.p.ratings.overall.r = 988
  later.p.reviews = [{ item: THREATENED, step: 0, due: dayOf(new Date()) }]
  withToday(later)
  return [
    { name: 'practice-puzzle', state: await inMates(true, false, true, true), hash: mates, sizes: both },
    { name: 'practice-solved', state: solved, hash: mates },
    { name: 'practice-wrong', state: missed, hash: mates, sizes: both, wait: 6000 },
    { name: 'playout', state: atGuided(upTo('p7'), p7, p7.guided.length), hash: '#/lesson/p7/guided', sizes: both },
    { name: 'playout-queen', state: atGuided(upTo('p7'), p7, p7.guided.length + 1), hash: '#/lesson/p7/guided' },
    { name: 'placement-rating', state: await inPlacement(0).then((s) => ((s.p.placement!.phase = 'rating'), s)), hash: '#/placement', sizes: both },
    { name: 'placement-intro', state: await inPlacement(0).then((s) => ((s.p.placement!.phase = 'intro'), s)), hash: '#/placement', sizes: both },
    { name: 'placement-test', state: await inPlacement(9), hash: '#/placement', sizes: both, wait: 1200 },
    { name: 'placement-right', state: await tested(THREATENED, { step: 2, phase: 'solved', last: { move: 'f4h6' } }, true), hash: '#/placement', sizes: both },
    { name: 'placement-missed', state: await tested(THREATENED, { phase: 'shown', misses: 1, last: { move: 'e8e7' } }, false), hash: '#/placement', sizes: both, wait: 3500 },
    { name: 'placement-check', state: await inCheck(), hash: '#/placement', sizes: both },
    { name: 'placement-check-missed', state: await inCheck(1), hash: '#/placement', sizes: both },
    { name: 'placement-result', state: await placementResult(), hash: '#/placement', sizes: both },
    { name: 'placement-result-full', state: await placementResult(), hash: '#/placement', full: true },
    { name: 'exam-home', state: withToday(examReady()), hash: '#/', sizes: both },
    { name: 'exam-later', state: later, hash: '#/', sizes: both },
    { name: 'exam-owed', state: withToday(await examOver(false)), hash: '#/', sizes: both },
    { name: 'exam-start', state: examReady(), hash: '#/exam/pawn', sizes: both },
    { name: 'exam-question', state: await inExam([true, true]), hash: '#/exam/pawn', sizes: both },
    { name: 'exam-puzzle', state: await inExam([true, true, true, false, true], [true, true, false]), hash: '#/exam/pawn', wait: 1200 },
    { name: 'exam-failed', state: await examOver(false), hash: '#/exam/pawn', sizes: both },
    { name: 'promotion', state: promoted(), hash: '#/promotion', sizes: both, wait: 900 },
    { name: 'promoted-learn', state: { ...promoted(), p: { ...promoted().p, promotion: null } }, hash: '#/learn', sizes: both },
    { name: 'refresher-home', state: withToday(await slipped()), hash: '#/' },
    { name: 'refresher-reading', state: await inRefresher('reading'), hash: '#/refresher', full: true },
    { name: 'refresher-question', state: await inRefresher('questions'), hash: '#/refresher' },
  ]
}

export async function scenes(): Promise<Scene[]> {
  const p2 = await lessonFile('p2')
  const p3 = await lessonFile('p3')
  const at = (hash: string) => `#/lesson/${hash}`
  const midway = () => withToday(withGames(readingDone(busy(upTo('p3')), p3)))
  const back = midway()
  back.p.reviews = [{ item: THREATENED, step: 0, due: dayOf(new Date()) }]
  const done = midway()
  done.p.today!.done = done.p.today!.plan.map((t) => t.id)
  const middle = 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 h3 O-O Nc3 h6 a3 a6 Re1 Be6 Bxe6 fxe6 Be3 Bxe3 Rxe3 Qe8'
  const mated = 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'
  const over = (moves: string, side: 'w' | 'b', result: 'win' | 'loss') => {
    const s = inGame(withGames(placed()), moves, side)
    s.p.game!.over = { result, how: 'checkmate', before: 1042, after: result === 'win' ? 1072 : 1012 }
    return s
  }
  const quit = inGame(withGames(placed()), middle)
  resign(quit, new Date())
  return [
    { name: 'home-new', state: brandNew(), hash: '#/', sizes: both },
    { name: 'home-placed', state: withToday(placed()), hash: '#/', sizes: both },
    { name: 'home-midway', state: midway(), hash: '#/', sizes: both },
    { name: 'home-start', state: await inPlacement(0).then((s) => ((s.p.placement!.phase = 'intro'), s)), hash: '#/', sizes: both },
    { name: 'home-test', state: await inPlacement(9), hash: '#/', sizes: both },
    { name: 'home-locked', state: await inPlacement(9), hash: '#/', act: (page) => page.locator('.tabs a').nth(2).click({ force: true }) },
    { name: 'home-playing', state: withToday(inGame(withGames(placed()), middle)), hash: '#/', sizes: both },
    { name: 'home-review', state: withToday(back), hash: '#/', sizes: both },
    { name: 'home-done', state: done, hash: '#/' },
    { name: 'home-full', state: midway(), hash: '#/', full: true },
    { name: 'learn', state: midway(), hash: '#/learn', sizes: both },
    { name: 'learn-full', state: midway(), hash: '#/learn', full: true },
    { name: 'puzzles', state: midway(), hash: '#/puzzles', sizes: both },
    { name: 'play-new', state: placed(), hash: '#/play', sizes: both },
    { name: 'play-games', state: withGames(placed()), hash: '#/play', sizes: both },
    { name: 'game-start', state: inGame(placed(), 'e4 e5'), hash: '#/game', sizes: both },
    { name: 'game-middle', state: inGame(withGames(placed()), middle), hash: '#/game', sizes: both },
    { name: 'game-black', state: inGame(placed(), 'e4 e5 Nf3', 'b'), hash: '#/game' },
    { name: 'game-won', state: over(mated, 'w', 'win'), hash: '#/game', sizes: both },
    { name: 'game-lost', state: over(mated, 'b', 'loss'), hash: '#/game' },
    { name: 'game-quit', state: quit, hash: '#/game' },
    { name: 'progress', state: midway(), hash: '#/progress', sizes: both },
    { name: 'progress-full', state: midway(), hash: '#/progress', full: true },
    { name: 'about', state: midway(), hash: '#/about', sizes: both },
    { name: 'about-full', state: midway(), hash: '#/about', full: true },
    { name: 'install', state: brandNew(), hash: '#/install', sizes: both },
    { name: 'p2-reading', state: upTo('p2'), hash: at('p2/reading'), sizes: both },
    { name: 'p2-reading-full', state: upTo('p2'), hash: at('p2/reading'), full: true },
    { name: 'p2-choice', state: atQuestion(upTo('p2'), p2, 'p2-count-1'), hash: at('p2/questions'), sizes: both },
    { name: 'p2-tap', state: atQuestion(upTo('p2'), p2, 'p2-count-2'), hash: at('p2/questions') },
    { name: 'p2-tap-missed', state: atQuestion(upTo('p2'), p2, 'p2-count-2', { squares: ['c4', 'b1'] }), hash: at('p2/questions'), sizes: both },
    { name: 'p2-play', state: atQuestion(upTo('p2'), p2, 'p2-count-3'), hash: at('p2/questions') },
    { name: 'p2-play-missed', state: atQuestion(upTo('p2'), p2, 'p2-count-3', { move: 'b8c6' }), hash: at('p2/questions'), sizes: both, wait: 1500 },
    { name: 'p2-play-right', state: atQuestion(upTo('p2'), p2, 'p2-count-3', { move: 'c8e6' }), hash: at('p2/questions') },
    { name: 'p2-choice-missed', state: atQuestion(upTo('p2'), p2, 'p2-count-1', { option: 2 }), hash: at('p2/questions') },
    { name: 'p2-choice-right', state: atQuestion(upTo('p2'), p2, 'p2-count-1', { option: 0 }), hash: at('p2/questions') },
    { name: 'p2-second', state: atSecondWay(upTo('p2'), p2, 'bait'), hash: at('p2/questions'), sizes: both },
    { name: 'p2-guided', state: atGuided(upTo('p2'), p2, 4), hash: at('p2/guided'), sizes: both },
    { name: 'p2-guided-wrong', state: atGuided(upTo('p2'), p2, 6, { phase: 'wrong', misses: 1, last: { move: 'f3e5' } }), hash: at('p2/guided'), sizes: both, wait: 1500 },
    { name: 'p2-guided-hint', state: atGuided(upTo('p2'), p2, 3, { phase: 'ask', misses: 2 }), hash: at('p2/guided') },
    { name: 'p2-guided-shown', state: atGuided(upTo('p2'), p2, 3, { phase: 'shown', misses: 3, last: { move: 'a2a3' } }), hash: at('p2/guided') },
    { name: 'p2-guided-right', state: atGuided(upTo('p2'), p2, 4, { phase: 'solved', last: { move: 'g4d1' } }), hash: at('p2/guided') },
    ...(await Promise.all(['p1', 'p3', 'p4', 'p5', 'p6', 'p7'].map(looksAt))).flat(),
    ...(await drillScenes()),
    ...(await testScenes()),
  ]
}
