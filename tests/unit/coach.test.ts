import { describe, expect, it } from 'vitest'
import { Chess, COLOR_NAMES, PIECE_NAMES, playUci, turnOf, type Square } from '../../src/lib/chess'
import { explainWrong } from '../../src/lib/explain'
import { lessonIds, readLesson, readReplies, tasksOf } from '../../scripts/lib/content'

/** Every wrong move in every written lesson, with the sentence the coach works out for it. */
const said = await Promise.all(
  lessonIds().map(async (id) => {
    const table = readReplies(id)
    return tasksOf(await readLesson(id)).flatMap((t) =>
      Object.entries(table[t.fen]?.moves ?? {}).map(([uci, [score, pv]]) => {
        const line = pv.split(' ').filter(Boolean)
        const text = explainWrong({ fen: t.fen, uci, line, best: table[t.fen].best, score, mateTask: t.mate })
        return { where: `${t.where} ${uci}`, fen: t.fen, uci, line, score, text }
      }),
    )
  }),
).then((all) => all.flat())

/** Every capture the opponent makes in the engine's line, as "knight on d5". */
function lost({ fen, uci, line }: (typeof said)[number]) {
  const out: string[] = []
  let at = playUci(fen, uci)!.fen
  line.forEach((m, i) => {
    const played = playUci(at, m)
    if (!played) return
    if (i % 2 === 0 && played.move.captured) out.push(`${PIECE_NAMES[played.move.captured]} on ${played.move.to}`)
    at = played.fen
  })
  return out
}

describe('the coach’s own sentences, over every wrong move in the lessons', () => {
  it('has something to go through', () => {
    expect(said.length).toBeGreaterThan(1500)
  })
  it('are whole sentences that fit under the board', () => {
    const bad = said.filter(({ text }) => text.length > 215 || !/[.!]$/.test(text) || /undefined|NaN|null|centipawn| {2}/.test(text))
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
  it('name the piece that’s really taken', () => {
    const bad = said.filter((s) => {
      const claim = s.text.match(/^\w+ answers \S+ and takes your (\w+)\./)?.[1]
      const reply = playUci(playUci(s.fen, s.uci)!.fen, s.line[0] ?? '')
      return claim && claim !== PIECE_NAMES[reply!.move.captured!]
    })
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
  it('only call a piece lost next if the engine’s line takes it', () => {
    const named = said.filter((s) => /, your \w+ on [a-h][1-8] goes/.test(s.text))
    expect(named.length).toBeGreaterThan(20)
    const bad = named.filter((s) => !lost(s).includes(s.text.match(/, your (\w+ on [a-h][1-8]) goes/)![1]))
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
  it('only name a square when that piece is standing there now', () => {
    const bad = said.filter((s) => {
      const [, name, sq] = s.text.match(/, your (\w+) on ([a-h][1-8]) goes/) ?? []
      if (!sq) return false
      const now = new Chess(playUci(playUci(s.fen, s.uci)!.fen, s.line[0])!.fen).get(sq as Square)
      return !now || PIECE_NAMES[now.type] !== name || now.color !== turnOf(s.fen)
    })
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
  it('only speak of a forced checkmate when the engine found one', () => {
    const bad = said.filter((s) => {
      const foe = COLOR_NAMES[turnOf(s.fen) === 'w' ? 'b' : 'w']
      return s.text.includes(`${foe} can now force checkmate`) || s.text.includes(`Now ${foe} can force checkmate`) ? s.score > -25000 : false
    })
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
  it('never turn the engine’s number into points', () => {
    // The only points it may give come from counting one trade: never more than a queen.
    const bad = said.filter((s) => [...s.text.matchAll(/(\d+) points?/g)].some((m) => Number(m[1]) > 9) || /worse off by|\bpoints worse\b/.test(s.text))
    expect(bad.map((b) => `${b.where}: ${b.text}`)).toEqual([])
  })
})
