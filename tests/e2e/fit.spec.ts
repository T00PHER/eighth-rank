/**
 * Everything with a board fits without scrolling: board, coach and the big button, on an iPhone
 * (402 by 874, with the safe areas of a Home Screen app) and on a 1440 by 900 MacBook.
 *
 * It goes through every question and every guided position in every lesson: before the answer,
 * after a right one, and after each wrong one that has its own text, plus the longest sentences
 * the coach works out by itself. Then the drills with the most to say.
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { GUIDED } from '../../src/config'
import { writtenLessons } from '../../src/content/catalog'
import type { Lesson } from '../../src/content/types'
import { attackedSquares, playUci, SQUARES, type Square } from '../../src/lib/chess'
import { explainWrong } from '../../src/lib/explain'
import type { Answer, DrillItem, Run, State } from '../../src/lib/progress'
import { isRight } from '../../src/lib/questions'
import { tapReason } from '../../src/lib/why'
import { readReplies, stepFens } from '../../scripts/lib/content'
import { bare, uciFor } from '../../scripts/lib/facts'
import { start } from './driver'
import { atGuided, atPractice, atQuestion, atSecondWay, lessonFile, onBoard, swap, upTo } from './states'

type Look = {
  name: string
  state: () => State
  stage: 'questions' | 'guided'
  /** What must be on screen, so a look at the wrong thing can't pass. */
  sees: { verdict: 'right' | 'wrong' } | { text: string }
}

const plain = (text: string) => text.replaceAll('**', '')

/** The wrong moves worth looking at: the ones with their own text, and the two longest answers. */
function wrongMoves(lesson: Lesson, fen: string, own: Record<string, string>, accept: string[]) {
  const row = readReplies(lesson.id)[fen]
  const named = Object.keys(own).map((san) => uciFor(fen, san)!)
  const longest = Object.entries(row?.moves ?? {})
    .filter(([uci]) => !own[bare(playUci(fen, uci)!.move.san)] && !accept.includes(uci))
    .map(([uci, [score, pv]]) => ({ uci, size: explainWrong({ fen, uci, line: pv.split(' ').filter(Boolean), best: row.best, score, answer: accept[0] }).length }))
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)
    .map((m) => m.uci)
  return [...named, ...longest]
}

function looks(lesson: Lesson): Look[] {
  const base = () => upTo(lesson.id)
  const out: Look[] = []
  for (const c of lesson.concepts) {
    for (const q of c.questions) {
      const ask = (name: string, answer?: Answer) =>
        out.push({
          name: `${q.id} ${name}`,
          stage: 'questions',
          state: () => atQuestion(base(), lesson, q.id, answer),
          sees: answer ? { verdict: isRight(q, answer) ? 'right' : 'wrong' } : { text: plain(q.ask) },
        })
      ask('asked')
      if (q.kind === 'choice') q.options.forEach((_, i) => ask(`option ${i + 1}`, { option: i }))
      if (q.kind === 'tap') {
        ask('right', { squares: q.answer })
        ask('nothing right', { squares: ['a1'] })
        for (const sq of Object.keys(q.rule.type === 'list' ? (q.wrong ?? {}) : {})) ask(`with ${sq}`, { squares: [...q.answer, sq] })
        // The longest the coach can get: the wordiest square too many, with the wordiest one left out.
        const [extra, missed] = [SQUARES.filter((sq) => !q.answer.includes(sq)), q.answer].map(
          (list) => [...list].sort((a, b) => tapReason(q, b).length - tapReason(q, a).length)[0],
        )
        ask(`${extra} for ${missed}`, { squares: [extra, ...q.answer.filter((sq) => sq !== missed)] })
      }
      if (q.kind === 'play') {
        for (const m of q.accept) ask(`right ${m}`, { move: m })
        for (const m of wrongMoves(lesson, q.fen, q.wrong ?? {}, q.accept)) ask(`wrong ${m}`, { move: m })
      }
    }
    out.push({ name: `${c.id} second way`, stage: 'questions', state: () => atSecondWay(base(), lesson, c.id), sees: { text: plain(c.secondWay.text) } })
  }
  lesson.guided.forEach((g, i) => {
    stepFens(g).forEach((fen, step) => {
      const s = g.steps[step]
      const run = (name: string, r: Partial<Run>) =>
        out.push({
          name: `${g.id} step ${step + 1} ${name}`,
          stage: 'guided',
          state: () => atGuided(base(), lesson, i, { step, ...r }),
          sees: r.phase === 'ask' ? { text: plain(s.say ?? g.say) } : { verdict: r.phase === 'solved' ? 'right' : 'wrong' },
        })
      run('asked', { phase: 'ask' })
      run('hinted', { phase: 'ask', misses: 2 })
      for (const m of s.accept) run(`right ${m}`, { phase: 'solved', last: { move: m } })
      for (const m of wrongMoves(lesson, fen, s.wrong ?? {}, s.accept)) run(`wrong ${m}`, { phase: 'wrong', misses: 1, last: { move: m } })
      run('shown', { phase: 'shown', misses: GUIDED.showAnswerAfter, last: { move: wrongMoves(lesson, fen, {}, s.accept)[0] } })
    })
  })
  return out
}

/** What sticks out, in pixels. Everything zero or less means it all fits. */
export const measure = (page: Page) =>
  page.evaluate(() => {
    const box = (q: string) => document.querySelector(q)?.getBoundingClientRect()
    const safe = (side: string) => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.cssText = `position: fixed; height: var(--safe-${side})`
      const { height } = probe.getBoundingClientRect()
      probe.remove()
      return height
    }
    const panel = document.querySelector('.panel')!
    const main = box('[data-main]')!
    const board = box('.board')!
    const side = panel.getBoundingClientRect()
    const beside = side.left >= board.right - 1
    return {
      page: document.documentElement.scrollHeight - innerHeight,
      text: panel.scrollHeight - panel.clientHeight,
      button: Math.ceil(main.bottom + safe('bottom') - innerHeight),
      top: Math.ceil(safe('top') - box('.top')!.top - parseFloat(getComputedStyle(document.querySelector('.top')!).paddingTop)),
      overlap: beside ? 0 : Math.ceil(board.bottom - side.top - 1),
      wide: Math.ceil(document.documentElement.scrollWidth - innerWidth),
      board: Math.round(board.width),
      verdict: document.querySelector<HTMLElement>('[data-verdict]')?.dataset.verdict,
      said: document.querySelector('.coach-text')?.textContent ?? '',
    }
  })

for (const { id, title } of writtenLessons('pawn'))
  test(`${title}: every question and position fits @mac`, async ({ page, isMobile }) => {
    test.setTimeout(120_000)
    const lesson = await lessonFile(id)
    const all = looks(lesson)
    expect(all.length).toBeGreaterThan(80)
    await start(page, all[0].state(), `#/lesson/${id}/questions`)
    const bad: string[] = []
    let smallest = 999
    for (const look of all) {
      await swap(page, look.state(), `#/lesson/${id}/${look.stage}`)
      const { board, verdict, said, ...over } = await measure(page)
      smallest = Math.min(smallest, board)
      if ('text' in look.sees ? !said.includes(look.sees.text) || verdict : verdict !== look.sees.verdict)
        bad.push(`${look.name}: shows ${verdict ?? 'a question'}, “${said}”`)
      const out = Object.entries(over).filter(([, px]) => px > 0)
      if (out.length) bad.push(`${look.name}: ${out.map(([k, px]) => `${k} ${px}px`).join(', ')}`)
    }
    expect(bad).toEqual([])
    // Fitting by shrinking the board to a stamp doesn't count.
    expect(smallest).toBeGreaterThanOrEqual(isMobile ? 250 : 560)
  })

const DRILLS: Record<DrillItem['drill'], string> = { attacks: 'p1', loses: 'p3', trade: 'p4', opening: 'p6', stalemate: 'p7' }

test('the drills with the most to say fit too @mac', async ({ page, isMobile }) => {
  test.setTimeout(120_000)
  const bad: string[] = []
  let smallest = 999
  let started = false
  for (const [kind, id] of Object.entries(DRILLS) as [DrillItem['drill'], string][]) {
    const items = JSON.parse(readFileSync(new URL(`../../public/drills/${kind}.json`, import.meta.url), 'utf8')) as DrillItem[]
    const lesson = await lessonFile(id)
    const hash = `#/lesson/${id}/practice`
    /** The wrong option that brings the longest text with it. */
    const worst = (d: DrillItem) =>
      d.options!.reduce((most, o, i, all) => (!o.right && (all[most].right || size(o) > size(all[most])) ? i : most), 0)
    const size = (o: { text: string; note?: string }) => o.text.length + (o.note?.length ?? 0)
    const total = (d: DrillItem) => (d.note?.length ?? 0) + (d.options ? size(d.options[worst(d)]) : 0)
    for (const d of items.sort((a, b) => total(b) - total(a)).slice(0, 12)) {
      const at = (run?: Partial<Run>, right?: boolean) => onBoard(atPractice(upTo(id), lesson), `practice:${id}`, d, run, right)
      const squares = kind === 'attacks' ? (attackedSquares(d.fen, d.square as Square) as string[]) : []
      // One square too many and one left out, or the wordiest wrong option.
      const extra = SQUARES.find((sq) => !squares.includes(sq) && sq !== d.square)!
      const last = kind === 'attacks' ? { squares: [...squares.slice(1), extra] } : { option: worst(d) }
      for (const [name, state] of [
        ['asked', at()],
        ['missed', at({ phase: 'shown', misses: 1, last }, false)],
      ] as const) {
        if (!started) {
          await start(page, state, hash)
          await page.locator('.board').waitFor()
          started = true
        }
        await swap(page, state, hash)
        const { board, verdict, said, ...over } = await measure(page)
        smallest = Math.min(smallest, board)
        if (verdict !== (name === 'asked' ? undefined : 'wrong')) bad.push(`${d.id} ${name}: shows ${verdict ?? 'a question'}, “${said}”`)
        const out = Object.entries(over).filter(([, px]) => px > 0)
        if (out.length) bad.push(`${d.id} ${name}: ${out.map(([k, px]) => `${k} ${px}px`).join(', ')}, “${said}”`)
      }
    }
  }
  expect(bad).toEqual([])
  expect(smallest).toBeGreaterThanOrEqual(isMobile ? 250 : 560)
})
