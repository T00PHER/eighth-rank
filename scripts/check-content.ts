/**
 * npm run check:content [-- p2 p3] [--cached]
 *
 * Recomputes every claim in every lesson with chess.js and Stockfish at depth 16, and fails on
 * any mismatch. `--cached` reuses earlier engine results while writing. Finish with a run
 * without it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DEPTH, GATE } from '../src/config'
import { lessonEntry, writtenLessons } from '../src/content/catalog'
import type { Block, Check, Lesson, Position, Question, ReplyTable } from '../src/content/types'
import {
  Chess,
  attackedSquares,
  boardOf,
  hitPieces,
  matingMoves,
  playUci,
  targetsOf,
  turnOf,
  stalemateSquares,
  stepsOf,
  undefendedPieces,
  type Square,
} from '../src/lib/chess'
import { lessonIds, readLesson, readReplies, stepFens, tableFor, tasksOf, type Task } from './lib/content'
import { withEngines, type Line } from './lib/engine'
import { bare, checkWords, moveDiff, runCheck, same, uciFor, unclear, type Oracle } from './lib/facts'
import { judge, type Verdict } from './lib/judge'
import { fenAfter, fenFrom } from './lib/source'

const args = process.argv.slice(2)
const cached = args.includes('--cached')
const wanted = args.filter((a) => !a.startsWith('--'))
const started = Date.now()

/** Pawn readings run 300 to 500 words, up to 900 by Rook. */
const WORDS = { pawn: [300, 500], knight: [300, 650], bishop: [300, 780], rook: [300, 900], queen: [300, 900], king: [300, 900] }
/** Longest texts that still fit under the board on an iPhone (see tests/e2e/fit.spec.ts). */
const FIT = { ask: 230, askChoice: 130, option: 48, why: 300, whyChoice: 140, wrong: 215, para: 330, second: 330, say: 270, right: 230, guidedWrong: 280 }

const fails: string[] = []
const fail = (where: string) => (what: string) => {
  const line = `${where}: ${what}`
  if (!fails.includes(line)) fails.push(line)
}

// ---------- The engine, asked once per position ----------

const CACHE = new URL('../.cache/verdicts.json', import.meta.url)
type Saved = { verdicts: Record<string, Verdict>; replies: Record<string, Line[]>; tables: Record<string, ReplyTable[string]> }
const known: Saved = cached && existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : { verdicts: {}, replies: {}, tables: {} }
const needVerdict = new Map<string, number>()
const needReply = new Set<string>()
const oracle: Oracle = {
  verdict(fen, expected = 3) {
    if (!known.verdicts[fen]) needVerdict.set(fen, Math.max(expected, needVerdict.get(fen) ?? 0))
    return known.verdicts[fen] ?? null
  },
  replies(fen) {
    const lines = known.replies[fen]
    if (!lines) {
      needReply.add(fen)
      return null
    }
    return { best: lines[0].move, close: lines.filter((l) => lines[0].cp - l.cp <= 50).map((l) => l.move) }
  },
}

// ---------- One lesson ----------

const words = (text: string) => text.replaceAll('**', '').split(/\s+/).filter(Boolean).length
const textOf = (b: Block) => (b.kind === 'board' ? b.caption : b.text)
const hasSquare = (text: string) => /\b[a-h][1-8]\b/.test(text)

function checkPosition(where: string, p: Position) {
  const report = fail(where)
  try {
    const real = fenFrom(p.from)
    if (real !== p.fen) report(`"${p.from}" leads to ${real}, not ${p.fen}`)
  } catch (e) {
    report((e as Error).message)
  }
  const chess = new Chess(p.fen)
  for (const a of p.arrows ?? []) if (!chess.get(a.slice(0, 2) as Square)) report(`arrow ${a} starts on an empty square`)
}

/** Positions a list of checks sets up, so the words can be read against them too. */
function fensOf(checks: Check[] | undefined, board: string | null): string[] {
  const out: string[] = []
  for (const c of checks ?? []) {
    try {
      const fen = c.from ? fenFrom(c.from) : (c.fen ?? board)
      if (!fen) continue
      out.push(fen)
      // Every position on the way counts, so the text can talk about each move.
      const line = c.after?.split(/\s+/) ?? []
      line.forEach((_, i) => out.push(fenAfter(line.slice(0, i + 1).join(' '), fen)))
    } catch {
      // Reported by runCheck.
    }
  }
  return out
}

function checkBlocks(where: string, blocks: Block[]) {
  const boards = blocks.flatMap((b) => (b.kind === 'board' ? [b.fen] : []))
  const side = blocks.find((b) => b.kind === 'board')?.side ?? 'w'
  const ids = new Set<string>()
  blocks.forEach((b, i) => {
    const at = `${where} ${b.id}`
    if (ids.has(b.id)) fail(at)('this id is used twice')
    ids.add(b.id)
    const checks = b.kind === 'do' ? undefined : b.check
    if (b.kind === 'board') {
      checkPosition(at, b)
      if (!checks?.length) fail(at)('a board needs a check line')
    }
    if (b.kind === 'text' && hasSquare(b.text) && !checks?.length) fail(at)('it names a square, so it needs a check line')
    // A paragraph without its own board is about the one before it, or the next one.
    const near = b.kind === 'board' ? b : (blocks.slice(0, i).findLast((x) => x.kind === 'board') ?? blocks.find((x) => x.kind === 'board'))
    const fen = near && near.kind === 'board' ? near.fen : null
    for (const c of checks ?? []) runCheck(c, fen, oracle, fail(at))
    checkWords(textOf(b), [...boards, ...fensOf(checks, fen)], near && near.kind === 'board' ? near.side : side, fail(at))
  })
}

function limit(where: string, name: string, text: string | undefined, max: number) {
  const n = (text ?? '').replaceAll('**', '').length
  if (n > max) fail(where)(`${name} is ${n} characters, over ${max}: "${text!.slice(0, 50)}..."`)
}

function checkAccept(where: string, fen: string, accept: string[], mate: boolean | undefined) {
  const report = fail(where)
  if (mate) {
    const real = matingMoves(fen)
    if (!real.length) report('there is no mate in one here')
    if (!same(accept, real)) report(`the mates are ${real.join(' ')}, not ${accept.join(' ')}`)
    return
  }
  const v = oracle.verdict(fen, accept.length)
  if (!v) return
  unclear(v, fen, report)
  if (!same(accept, v.accept)) report(moveDiff(fen, accept, v))
}

/** Wrong moves the text explains: legal, really wrong, and about the reply the board plays. */
function checkWrong(where: string, fen: string, side: 'w' | 'b', accept: string[], wrong: Record<string, string>, checks: Check[] | undefined, table: ReplyTable, max: number) {
  for (const [san, text] of Object.entries(wrong)) {
    const at = `${where} after ${san}`
    limit(at, 'the coach', text, max)
    const uci = uciFor(fen, san)
    if (!uci) {
      fail(at)('illegal')
      continue
    }
    const played = playUci(fen, uci)!
    if (bare(played.move.san) !== san) fail(at)(`write it as ${bare(played.move.san)}`)
    if (accept.includes(uci)) fail(at)('this move is accepted')
    const row = table[fen]?.moves[uci]
    const reply = row?.[1].split(' ')[0]
    const after = reply ? playUci(played.fen, reply) : null
    const said = checks?.find((c) => !c.fen && !c.from && !c.after && c.reply?.[san])?.reply?.[san]
    if (!said && !new Chess(played.fen).isGameOver()) fail(at)('name the reply in a check line')
    if (said && after && bare(said) !== bare(after.move.san)) fail(at)(`the board plays ${after.move.san}, not ${said}`)
    checkWords(text, [fen, ...fensOf(checks, fen), played.fen, ...(after ? [after.fen] : [])], side, fail(at))
  }
}

function checkQuestion(where: string, q: Question, table: ReplyTable) {
  const report = fail(where)
  checkPosition(where, q)
  for (const c of q.check ?? []) runCheck(c, q.fen, oracle, report)
  const fens = [q.fen, ...fensOf(q.check, q.fen)]
  const choice = q.kind === 'choice'
  limit(where, 'the question', q.ask, choice ? FIT.askChoice : FIT.ask)
  limit(where, 'the answer', q.why, choice ? FIT.whyChoice : FIT.why)
  checkWords(q.ask, fens, q.side, report)
  checkWords(q.why, fens, q.side, report)
  if (q.kind === 'choice') {
    if (!q.check?.length) report('multiple choice needs a check line')
    const texts = q.options.map((o) => (typeof o === 'string' ? o : o.text))
    if (texts.length < 3) report('give at least two wrong options')
    if (new Set(texts).size < texts.length) report('two options are the same')
    for (const t of texts) {
      limit(where, 'an option', t, FIT.option)
      checkWords(t, fens, q.side, report)
    }
    for (const o of q.options.slice(1) as { text: string; wrong: string }[]) {
      limit(where, `the coach on "${o.text}"`, o.wrong, FIT.wrong)
      checkWords(o.wrong, fens, q.side, report)
    }
  }
  if (q.kind === 'tap') {
    const chess = new Chess(q.fen)
    const real =
      q.rule.type === 'attackers'
        ? chess.attackers(q.rule.of as Square, q.rule.color)
        : q.rule.type === 'attacks'
          ? attackedSquares(q.fen, q.rule.from as Square)
          : q.rule.type === 'targets'
            ? targetsOf(q.fen, q.rule.from as Square)
            : q.rule.type === 'hit'
              ? hitPieces(q.fen, q.rule.color)
              : q.rule.type === 'undefended'
                ? undefendedPieces(q.fen, q.rule.color)
                : q.rule.type === 'steps'
                  ? stepsOf(q.fen, q.rule.from as Square)
                  : q.rule.type === 'stalemates'
                    ? stalemateSquares(q.fen, q.rule.from as Square)
                    : null
    if (real && !same(q.answer, real)) report(`the answer is ${real.sort().join(' ')}, not ${q.answer.join(' ')}`)
    if (!real && !q.check?.length) report('a hand-written list needs a check line')
    if (!q.answer.length) report('there is nothing to tap')
    for (const [sq, text] of Object.entries(q.wrong ?? {})) {
      // A right square may have text too: it's shown when I miss it.
      limit(where, `the coach on ${sq}`, text, FIT.wrong)
      checkWords(text, fens, q.side, report)
    }
  }
  if (q.kind === 'play') {
    if (turnOf(q.fen) !== q.side) report('it has to be my move')
    checkAccept(where, q.fen, q.accept, q.mate)
    checkWrong(where, q.fen, q.side, q.accept, q.wrong ?? {}, q.check, table, FIT.wrong)
  }
}

function checkLesson(id: string, lesson: Lesson, table: ReplyTable) {
  const entry = lessonEntry(id)
  const report = fail(id)
  if (lesson.id !== id) report(`the file calls itself ${lesson.id}`)

  // The reading.
  const { reading, short } = lesson
  const n = reading.reduce((sum, b) => sum + words(textOf(b)), 0)
  const [min, max] = WORDS[entry.rank]
  if (n < min || n > max) report(`the reading is ${n} words. It should be ${min} to ${max}`)
  const boards = reading.filter((b) => b.kind === 'board')
  if (boards.length < 2 || boards.length > 3) report(`the reading has ${boards.length} boards. It should have two or three`)
  if (reading[reading.length - 1].kind !== 'do' || reading.filter((b) => b.kind === 'do').length !== 1) report('end the reading with one thing to do in my next game')
  checkBlocks(`${id} reading`, reading)
  const s = short.reduce((sum, b) => sum + words(textOf(b)), 0)
  if (s < 60 || s > 200) report(`the one-minute version is ${s} words. It should be 60 to 200`)
  checkBlocks(`${id} short`, short)

  // The questions.
  const { concepts } = lesson
  if (concepts.length !== GATE.concepts) report(`${concepts.length} concepts. It should be ${GATE.concepts}`)
  const onBoard = concepts.filter((c) => c.questions.every((q) => q.kind !== 'choice')).length
  if (onBoard < 3) report(`${onBoard} concepts are answered on the board. It should be at least three`)
  const read = new Set(boards.map((b) => boardOf((b as Position).fen)))
  for (const c of concepts) {
    const at = `${id} ${c.id}`
    if (c.questions.length < 3) fail(at)(`${c.questions.length} questions. It should be at least three`)
    const fresh = c.questions.filter((q) => !read.has(boardOf(q.fen))).length
    if (fresh < Math.ceil((c.questions.length * 2) / 3)) fail(at)(`only ${fresh} questions use a position that isn't in the reading`)
    const para = reading.find((b) => b.id === c.para)
    if (!para) fail(at)(`there is no paragraph called ${c.para}`)
    else limit(at, 'the paragraph behind it', textOf(para), FIT.para)
    checkPosition(`${at} second way`, c.secondWay)
    if (!c.secondWay.check?.length) fail(`${at} second way`)('it needs a check line')
    for (const k of c.secondWay.check ?? []) runCheck(k, c.secondWay.fen, oracle, fail(`${at} second way`))
    limit(`${at} second way`, 'the text', c.secondWay.text, FIT.second)
    checkWords(c.secondWay.text, [c.secondWay.fen, ...fensOf(c.secondWay.check, c.secondWay.fen)], c.secondWay.side, fail(`${at} second way`))
    const same = c.questions.map((q) => q.ask + boardOf(q.fen))
    if (new Set(same).size < same.length) fail(at)('two questions are the same')
    for (const q of c.questions) checkQuestion(q.id, q, table)
  }

  // The guided lesson.
  const { guided } = lesson
  if (guided.length < 6 || guided.length > 8) report(`${guided.length} guided positions. It should be six to eight`)
  for (const g of guided) {
    checkPosition(g.id, g)
    limit(g.id, 'the coach', g.say, FIT.say)
    const fens = stepFens(g)
    if (fens.length !== g.steps.length) fail(g.id)(`only ${fens.length} of ${g.steps.length} steps can be played`)
    fens.forEach((fen, i) => {
      const step = g.steps[i]
      const at = g.steps.length > 1 ? `${g.id} step ${i + 1}` : g.id
      const report = fail(at)
      const more = i < g.steps.length - 1
      if (turnOf(fen) !== g.side) report('it has to be my move')
      if (more && step.accept.length !== 1) report('a step that leads to another needs exactly one accepted move')
      if (more && !step.then) report('say what the opponent plays next')
      if (i > 0 && !step.say) report('say something before this move')
      for (const c of step.check ?? []) runCheck(c, fen, oracle, report)
      const known = [fen, ...fensOf(step.check, fen)]
      checkWords(i === 0 ? g.say : (step.say ?? ''), known, g.side, report)
      limit(at, 'the coach', step.say, FIT.say)
      checkAccept(at, fen, step.accept, step.mate)
      for (const uci of step.accept) {
        const played = playUci(fen, uci)
        if (!played) continue
        const san = bare(played.move.san)
        const text = typeof step.right === 'string' ? step.right : step.right[san]
        if (!text) report(`nothing to say after ${san}`)
        else {
          limit(at, `the coach after ${san}`, text, FIT.right)
          checkWords(text, [...known, played.fen], g.side, report)
        }
        if (step.then && more) {
          const real = oracle.replies(played.fen)
          if (!playUci(played.fen, step.then)) report(`${step.then} is illegal after ${san}`)
          else if (real && !real.close.includes(step.then)) report(`${step.then} isn't a sensible answer to ${san}: ${real.best} is better`)
        }
      }
      if (typeof step.right !== 'string')
        for (const san of Object.keys(step.right)) if (!step.accept.includes(uciFor(fen, san) ?? '')) report(`${san} isn't accepted, but has text for being right`)
      checkWrong(at, fen, g.side, step.accept, step.wrong ?? {}, step.check, table, FIT.guidedWrong)
    })
  }
  for (const p of lesson.playouts ?? []) {
    checkPosition(p.id, p)
    if (turnOf(p.fen) !== p.side) fail(p.id)('it has to be my move')
    const v = oracle.verdict(p.fen, 1)
    if (v && v.best < 25000 && v.best < 500) fail(p.id)(`this isn't winning: ${v.best}`)
    checkWords(p.say, [p.fen], p.side, fail(p.id))
    limit(p.id, 'the coach', p.say, FIT.say)
  }

  const ids = [...concepts.flatMap((c) => c.questions.map((q) => q.id)), ...guided.map((g) => g.id), ...(lesson.playouts ?? []).map((p) => p.id)]
  const every = JSON.stringify(lesson)
  if (/\d\s?%|percent/i.test(every)) report('no statistics in a lesson without a named source')
  return ids
}

// ---------- The run ----------

const files = lessonIds()
if (!wanted.length)
  for (const { id } of writtenLessons()) if (!files.includes(id)) fail(id)('the catalog says it is written, but there is no file')
for (const id of files) if (!lessonEntry(id).written) fail(id)('there is a file, but the catalog says it is not written')
const ids = files.filter((id) => !wanted.length || wanted.includes(id))
const lessons = await Promise.all(ids.map(async (id) => ({ id, lesson: await readLesson(id), table: readReplies(id) })))

const pass = () => {
  fails.length = 0
  const all: string[] = []
  for (const l of lessons) all.push(...checkLesson(l.id, l.lesson, l.table))
  for (const id of new Set(all.filter((x, i) => all.indexOf(x) !== i))) fail(id)('this id is used twice')
}
pass()

type Job = { fen: string; expected: number } | { reply: string } | { task: Task }
const taskKey = (t: Task) => [t.fen, t.mate, ...t.accept, ...Object.keys(t.wrong)].join()
const tasks = lessons.flatMap((l) => tasksOf(l.lesson))
const jobs: Job[] = [
  ...[...needVerdict].map(([fen, expected]) => ({ fen, expected })),
  ...[...needReply].map((reply) => ({ reply })),
  ...tasks.filter((t) => !known.tables[taskKey(t)]).map((task) => ({ task })),
]
if (jobs.length) {
  await withEngines(jobs, async (engine, job) => {
    if ('fen' in job) known.verdicts[job.fen] = await judge(engine, job.fen, job.expected)
    else if ('reply' in job) known.replies[job.reply] = await engine.analyse(job.reply, { multipv: 3, depth: DEPTH.checker })
    else
      try {
        known.tables[taskKey(job.task)] = await tableFor(engine, job.task)
      } catch (e) {
        fail(job.task.where)((e as Error).message)
      }
  })
  mkdirSync(new URL('.', CACHE), { recursive: true })
  writeFileSync(CACHE, JSON.stringify(known))
}
pass()

// The reply tables, computed again and compared line by line.
let rows = 0
for (const { id, lesson, table } of lessons) {
  const mine = tasksOf(lesson)
  for (const t of mine) {
    const real = known.tables[taskKey(t)]
    if (!real) continue
    rows += Object.keys(real.moves).length
    if (JSON.stringify(table[t.fen]) !== JSON.stringify(real)) fail(t.where)(`the reply table is out of date. Run: npm run replies -- ${id}`)
  }
  for (const fen of Object.keys(table)) if (!mine.some((t) => t.fen === fen)) fail(id)(`the reply table has a position the lesson doesn't use. Run: npm run replies -- ${id}`)
}

for (const { id, lesson } of lessons) {
  const n = lesson.reading.reduce((sum, b) => sum + words(textOf(b)), 0)
  const mine = fails.filter((f) => f.startsWith(id)).length
  console.log(
    `${mine ? '✗' : '✓'} ${id}  ${lessonEntry(id).title}: ${n} words, ${lesson.concepts.flatMap((c) => c.questions).length} questions, ${lesson.guided.length} guided positions${lesson.playouts?.length ? `, ${lesson.playouts.length} play-outs` : ''}`,
  )
}
if (fails.length) {
  console.log(`\n${fails.length} problems:`)
  for (const f of fails) console.log(`  ${f}`)
} else
  console.log(
    `\nAll ${lessons.length} lessons pass. ${Object.keys(known.verdicts).length} positions judged at depth ${DEPTH.checker}, ${rows} wrong moves replayed, ${Math.round((Date.now() - started) / 1000)}s${cached ? ' (cached: run again without --cached to finish)' : ''}.`,
  )
process.exit(fails.length ? 1 : 0)
