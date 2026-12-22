/** What the coach says after a wrong answer to a question. */
import type { Question, ReplyTable, Side } from '../content/types'
import { attackReason, Chess, COLOR_NAMES, nameAt, PIECE_NAMES, stalemateReason, stepReason, type Square } from './chess'
import { explainWrong } from './explain'
import type { Answer } from './progress'

/** Why my answer was wrong: the lesson's own words where it has them, otherwise worked out from the board. */
export function whyWrong(q: Question, a: Answer, replies: ReplyTable): string {
  if (q.kind === 'choice' && 'option' in a) {
    const o = q.options[a.option]
    return typeof o === 'string' ? q.why : o.wrong
  }
  if (q.kind === 'tap' && 'squares' in a) {
    const extra = a.squares.find((s) => !q.answer.includes(s))
    const missed = q.answer.find((s) => !a.squares.includes(s))
    const text = [extra && tapReason(q, extra), missed && `You missed ${missed}. ${tapReason(q, missed)}`]
    return text.filter(Boolean).join(' ').trim() || q.why
  }
  if (q.kind === 'play' && 'move' in a) {
    const san = new Chess(q.fen).move({ from: a.move.slice(0, 2), to: a.move.slice(2, 4), promotion: a.move[4] }).san
    const own = q.wrong?.[san.replace(/[+#]$/, '')]
    if (own) return own
    const row = replies[q.fen]
    const hit = row?.moves[a.move]
    if (hit)
      return explainWrong({
        fen: q.fen,
        uci: a.move,
        line: hit[1].split(' ').filter(Boolean),
        best: row.best,
        score: hit[0],
        mateTask: q.mate,
        answer: q.accept[0],
      })
  }
  return q.why
}

/** Says why a square is or isn't part of the answer, straight from the board. */
export function tapReason(q: Extract<Question, { kind: 'tap' }>, sq: string): string {
  if (q.wrong?.[sq]) return q.wrong[sq]
  const { rule } = q
  if (rule.type === 'list') return ''
  if (rule.type === 'steps') return stepReason(q.fen, rule.from as Square, sq as Square, q.side)
  if (rule.type === 'stalemates') return stalemateReason(q.fen, rule.from as Square, sq as Square)
  const chess = new Chess(q.fen)
  const there = chess.get(sq as Square)
  const name = there ? `${PIECE_NAMES[there.type]} on ${sq}` : ''
  if (rule.type === 'attackers') {
    if (!there) return `There’s no piece on ${sq}.`
    if (there.color !== rule.color) return `The ${name} is ${COLOR_NAMES[there.color]}’s.`
    return attackReason(q.fen, sq as Square, rule.of as Square)
  }
  if (rule.type === 'attacks' || rule.type === 'targets') {
    if (sq === rule.from) return `That’s the ${nameAt(chess, sq as Square)} itself.`
    if (there && there.color === chess.get(rule.from as Square)?.color)
      return `Its own ${PIECE_NAMES[there.type]} stands on ${sq}, so that square is guarded, not attacked.`
    if (!there && rule.type === 'targets') return `There’s nothing on ${sq} to attack.`
    return attackReason(q.fen, rule.from as Square, sq as Square)
  }
  if (!there) return `There’s no piece on ${sq}.`
  if (there.color !== rule.color) return `The ${name} is ${COLOR_NAMES[there.color]}’s.`
  const by = (color: Side) => {
    const from = chess.attackers(sq as Square, color)[0]
    return from && `the ${nameAt(chess, from)} on ${from}`
  }
  const foe = rule.color === 'w' ? 'b' : 'w'
  if (rule.type === 'hit') return by(foe) ? `The ${name} is attacked by ${by(foe)}.` : `Nothing of ${COLOR_NAMES[foe]}’s attacks the ${name}.`
  if (there.type === 'p' || there.type === 'k') return `The ${name} doesn’t count here.`
  return by(rule.color) ? `The ${name} is defended by ${by(rule.color)}.` : `No ${COLOR_NAMES[rule.color]} piece reaches the ${name}.`
}
