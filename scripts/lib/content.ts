/** The lesson files, and the one place that lists every position in a lesson where I have to move. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { Lesson, ReplyTable } from '../../src/content/types'
import { DEPTH } from '../../src/config'
import { Chess, matingMoves, playUci, toUci } from '../../src/lib/chess'
import type { Engine } from './engine'
import { judge, replies, wrongMoves } from './judge'

const LESSONS = new URL('../../src/content/lessons/', import.meta.url)
const REPLIES = new URL('../../src/content/replies/', import.meta.url)

export const lessonIds = () =>
  existsSync(LESSONS)
    ? readdirSync(LESSONS)
        .filter((f) => f.endsWith('.ts'))
        .map((f) => f.slice(0, -3))
        .sort()
    : []

export const lessonFile = (id: string) => new URL(`${id}.ts`, LESSONS)
export const replyFile = (id: string) => new URL(`${id}.json`, REPLIES)

export const readLesson = async (id: string): Promise<Lesson> => (await import(lessonFile(id).href)).default

export const readReplies = (id: string): ReplyTable =>
  existsSync(replyFile(id)) ? JSON.parse(readFileSync(replyFile(id), 'utf8')) : {}

/** Who stands where and whose move it is: what makes two boards the same board. */
export const boardKey = (fen: string) => fen.split(' ').slice(0, 2).join(' ')

/** Every board the lessons show, and the lesson it's in. Practice never repeats one of them. */
export async function lessonBoards(): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const id of lessonIds()) {
    const l = await readLesson(id)
    const fens = [
      ...[...l.reading, ...l.short].flatMap((b) => (b.kind === 'board' ? [b.fen] : [])),
      ...l.concepts.flatMap((c) => [c.secondWay.fen, ...c.questions.map((q) => q.fen)]),
      ...l.guided.flatMap(stepFens),
      ...(l.playouts ?? []).map((g) => g.fen),
    ]
    for (const fen of fens) if (!out.has(boardKey(fen))) out.set(boardKey(fen), id)
  }
  // The start of the game belongs to everyone.
  out.delete(boardKey(new Chess().fen()))
  return out
}

/** A position where I play a move, with the moves that count and the wrong ones the text explains. */
export type Task = { where: string; fen: string; accept: string[]; mate: boolean; wrong: Record<string, string> }

/** The positions of a guided step by step: my first accepted move, then the opponent's answer. */
export function stepFens(g: Lesson['guided'][number]): string[] {
  const fens = [g.fen]
  for (const step of g.steps.slice(0, -1)) {
    const mine = playUci(fens[fens.length - 1], step.accept[0])
    const theirs = mine && step.then ? playUci(mine.fen, step.then) : null
    if (!theirs) break
    fens.push(theirs.fen)
  }
  return fens
}

export function tasksOf(lesson: Lesson): Task[] {
  const out: Task[] = []
  for (const c of lesson.concepts)
    for (const q of c.questions)
      if (q.kind === 'play')
        out.push({ where: q.id, fen: q.fen, accept: q.accept, mate: !!q.mate, wrong: q.wrong ?? {} })
  for (const g of lesson.guided)
    stepFens(g).forEach((fen, i) => {
      const s = g.steps[i]
      out.push({ where: `${g.id} step ${i + 1}`, fen, accept: s.accept, mate: !!s.mate, wrong: s.wrong ?? {} })
    })
  return out
}

/** What every wrong move in a position costs. Moves the text names are searched as deep as the checker. */
export async function tableFor(engine: Engine, task: Task): Promise<ReplyTable[string]> {
  const { best } = await judge(engine, task.fen, task.accept.length)
  const accept = task.mate ? matingMoves(task.fen) : task.accept
  const wrong = wrongMoves(task.fen, accept)
  const named = Object.keys(task.wrong).map((san) => toUci(new Chess(task.fen).move(san)))
  const table = {
    ...(await replies(engine, task.fen, wrong.filter((u) => !named.includes(u)), best, DEPTH.replies)),
    ...(await replies(engine, task.fen, wrong.filter((u) => named.includes(u)), best, DEPTH.checker)),
  }
  return { best, moves: Object.fromEntries(Object.keys(table).sort().map((u) => [u, [best - table[u].loss, table[u].pv]])) }
}
