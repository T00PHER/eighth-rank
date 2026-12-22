/** The gate, from the outside: no address, refresh, back button or reopening gets past a stage. */
import { expect, test, type Page } from '@playwright/test'
import { STAGES, type Stage } from '../../src/lib/gate'
import type { State } from '../../src/lib/progress'
import { answer, asked, board, button, press, readAll, reopen, start } from './driver'
import { atGuided, atPractice, brandNew, lessonFile, placed, questionsPassed, readingDone, stored, upTo } from './states'

const at = (page: Page) => page.evaluate(() => location.hash)
const type = async (page: Page, hash: string) => {
  await page.evaluate((h) => (location.hash = h), hash)
  await page.waitForTimeout(120)
}

/** Each state of a lesson, and the furthest stage it allows. */
const cases: { name: string; stage: Stage; make: () => Promise<State> }[] = [
  { name: 'a new lesson', stage: 'reading', make: async () => upTo('p2') },
  { name: 'the reading done', stage: 'questions', make: async () => readingDone(upTo('p2'), await lessonFile('p2')) },
  { name: 'the questions passed', stage: 'guided', make: async () => questionsPassed(upTo('p2'), await lessonFile('p2')) },
]

for (const { name, stage, make } of cases)
  test(`with ${name}, every way in stops at ${stage}`, async ({ page, context }) => {
    await start(page, await make(), `#/lesson/p2/${stage}`)
    expect(await at(page)).toBe(`#/lesson/p2/${stage}`)
    const later = STAGES.slice(STAGES.indexOf(stage) + 1)
    for (const s of later) {
      // Typed into the address bar.
      await type(page, `#/lesson/p2/${s}`)
      expect(await at(page)).toBe(`#/lesson/p2/${stage}`)
      // Opened from outside, such as a bookmark, and refreshed.
      await page.goto(`./#/lesson/p2/${s}`)
      await page.reload()
      await expect.poll(() => at(page)).toBe(`#/lesson/p2/${stage}`)
      // Back and forward through addresses that were pushed by hand.
      await page.evaluate((x) => history.pushState(null, '', `#/lesson/p2/${x}`), s)
      await page.evaluate(() => history.pushState(null, '', '#/'))
      await page.goBack()
      await expect.poll(() => at(page)).toBe(`#/lesson/p2/${stage}`)
      // Closed and opened again on the later stage.
      page = await reopen(context, page, `#/lesson/p2/${s}`)
      await expect.poll(() => at(page)).toBe(`#/lesson/p2/${stage}`)
    }
  })

test('later lessons, themes, exams and games stay closed too', async ({ page }) => {
  await start(page, upTo('p2'), '#/learn')
  for (const [hash, to] of [
    ['#/lesson/p3/reading', '#/learn'],
    ['#/lesson/p7/practice', '#/learn'],
    ['#/lesson/n1/reading', '#/learn'],
    ['#/lesson/none/reading', '#/learn'],
    ['#/theme/hangingPiece', '#/puzzles'],
    ['#/theme/mateIn1', '#/puzzles'],
    ['#/exam/pawn', '#/learn'],
    ['#/checkpoint/pawn/1', '#/learn'],
    ['#/promotion', '#/'],
    ['#/game', '#/play'],
    ['#/retry/safety', '#/'],
  ]) {
    await type(page, hash)
    expect(await at(page), hash).toBe(to)
  }
})

test('nothing but the first steps opens before the placement test', async ({ page }) => {
  await start(page, brandNew(), '#/')
  for (const hash of ['#/learn', '#/puzzles', '#/play', '#/progress', '#/lesson/p1/reading', '#/game', '#/exam/pawn']) {
    await type(page, hash)
    expect(await at(page), hash).toBe('#/')
  }
  // The test itself waits for the Home Screen step.
  await type(page, '#/placement')
  expect(await at(page)).toBe('#/install')
})

test('a lesson goes reading, questions, guided, and a missed idea blocks until a new question on it is right', async ({ page }) => {
  const lesson = await lessonFile('p2')
  await start(page, upTo('p2'), '#/')
  await press(page)
  expect(await at(page)).toBe('#/lesson/p2/reading')
  await expect(button(page)).toHaveText(/Keep reading/)
  await readAll(page)
  await press(page)
  expect(await at(page)).toBe('#/lesson/p2/questions')

  // Miss the first idea, and only that one.
  const missed = await asked(page, lesson)
  await answer(page, missed.question, false)
  await expect(page.locator('.slip')).toBeVisible()
  await expect(button(page)).toHaveText(/Try a different question/)
  // The button is the only way on, and it doesn't lead past the questions.
  await page.evaluate(() => (location.hash = '#/lesson/p2/guided'))
  await expect.poll(() => at(page)).toBe('#/lesson/p2/questions')
  await press(page)

  const seen = [missed.question.id]
  const right = new Set<string>()
  for (let i = 0; i < 12 && right.size < 5; i++) {
    const now = await asked(page, lesson)
    expect(seen, 'a different question each time').not.toContain(now.question.id)
    seen.push(now.question.id)
    await answer(page, now.question, true)
    right.add(now.concept)
    const { p } = await stored(page)
    // Four right answers aren't enough: the missed idea has to come back and be right.
    expect(!!p.lessons.p2.passedAt).toBe(right.size === 5)
    await press(page)
  }
  expect(right.has(missed.concept)).toBe(true)
  expect(seen.length).toBe(6)
  await expect(page.getByText('Questions passed')).toBeVisible()
  await press(page)
  expect(await at(page)).toBe('#/lesson/p2/guided')
})

test('three misses among the first five send me back through the whole reading', async ({ page }) => {
  const lesson = await lessonFile('p2')
  await start(page, readingDone(upTo('p2'), lesson), '#/lesson/p2/questions')
  // Each idea's first question goes wrong, and the second try on it is right.
  const before: string[] = []
  const tried = new Set<string>()
  while (tried.size < 3) {
    const now = await asked(page, lesson)
    before.push(now.question.id)
    await answer(page, now.question, tried.has(now.concept))
    tried.add(now.concept)
    if (tried.size === 3) await expect(button(page)).toHaveText(/Back to the reading/)
    await press(page)
    if (tried.size < 3) await expect.poll(async () => (await asked(page, lesson)).question.id).not.toBe(now.question.id)
  }
  await expect.poll(() => at(page)).toBe('#/lesson/p2/reading')
  await expect(page.getByText('here’s the whole reading again')).toBeVisible()
  await page.evaluate(() => (location.hash = '#/lesson/p2/questions'))
  await expect.poll(() => at(page)).toBe('#/lesson/p2/reading')
  await readAll(page)
  await press(page)
  expect(before).not.toContain((await asked(page, lesson)).question.id)
})

test('three misses in a row on one idea bring another explanation of it, then a new question', async ({ page }) => {
  const lesson = await lessonFile('p2')
  await start(page, readingDone(upTo('p2'), lesson), '#/lesson/p2/questions')
  const first = await asked(page, lesson)
  for (let i = 0; i < 3; i++) {
    const now = await asked(page, lesson)
    expect(now.concept).toBe(first.concept)
    await answer(page, now.question, false)
    await press(page)
    if (i < 2) await expect.poll(async () => (await asked(page, lesson)).question.id).not.toBe(now.question.id)
  }
  const way = lesson.concepts.find((c) => c.id === first.concept)!.secondWay
  await expect(page.getByText('Another way to see it')).toBeVisible()
  await expect(board(page)).toHaveAttribute('data-fen', way.fen)
  // It's an explanation, not a way past the question.
  await type(page, '#/lesson/p2/guided')
  expect(await at(page)).toBe('#/lesson/p2/questions')
  await press(page)
  expect((await asked(page, lesson)).concept).toBe(first.concept)
  expect((await stored(page)).p.lessons.p2.passedAt).toBeUndefined()
})

test('the app holds no skip button and no test shortcut', async ({ page }) => {
  const lesson = await lessonFile('p2')
  for (const [state, hash] of [
    [upTo('p2'), '#/lesson/p2/reading'],
    [readingDone(upTo('p2'), lesson), '#/lesson/p2/questions'],
    [atGuided(upTo('p2'), lesson), '#/lesson/p2/guided'],
    [atPractice(upTo('p2'), lesson), '#/learn'],
    [placed(), '#/learn'],
  ] as const) {
    await start(page, state, hash)
    await expect(page.getByText(/\bskip\b/i)).toHaveCount(0)
  }
  // Nothing of the app's hangs on the window for a test to reach into, compared with an empty page.
  await start(page, upTo('p2'), '#/')
  const extra = await page.evaluate(() => {
    const empty = document.createElement('iframe')
    document.body.append(empty)
    const plain = new Set(Object.getOwnPropertyNames(empty.contentWindow))
    empty.remove()
    return Object.getOwnPropertyNames(window).filter((k) => !plain.has(k) && !/^\d+$/.test(k))
  })
  expect(extra).toEqual([])
  // And no flag in the address changes anything.
  await page.goto('./?dev=1&unlock=all#/lesson/p2/practice')
  await expect.poll(() => at(page)).toBe('#/lesson/p2/reading')
})
