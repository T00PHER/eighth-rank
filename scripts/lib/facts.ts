/**
 * The checks themselves. Each one recomputes a claim and reports a mismatch in plain words.
 * If one fails, fix the lesson. Never loosen a check to make a lesson pass.
 */
import { JUDGE } from '../../src/config'
import type { Check, Side } from '../../src/content/types'
import { Chess, PIECE_NAMES, SQUARES, attackedSquares, material, matingMoves, playUci, toUci, tryMove, type Square } from '../../src/lib/chess'
import { tradeValue } from '../../src/lib/explain'
import type { Verdict } from './judge'
import { fenAfter, fenFrom } from './source'

export type Report = (what: string) => void

/** Engine results. Null on the first pass, which only finds out what has to be searched. */
export type Oracle = {
  verdict: (fen: string, expected?: number) => Verdict | null
  /** The best answer to a move, in UCI form, with every answer about as good. */
  replies: (fen: string) => { best: string; close: string[] } | null
}

export const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()
const list = (a: string[]) => (a.length ? [...a].sort().join(' ') : 'none')
export const bare = (san: string) => san.replace(/[+#]$/, '')

/** A move written the normal way, as UCI. Null when it's illegal. */
export function uciFor(fen: string, san: string): string | null {
  try {
    return toUci(new Chess(fen).move(san))
  } catch {
    return null
  }
}

/** Whether a piece really could capture on a square, once pins are taken into account. */
function canReallyTake(fen: string, from: Square, on: Square) {
  const chess = new Chess(fen)
  const piece = chess.get(from)!
  if (piece.type === 'k') return true
  const target = chess.get(on)
  if (target?.type === 'k') return true
  // Put an enemy knight on the square and give the piece the move.
  const enemy = piece.color === 'w' ? 'b' : 'w'
  if (target) chess.remove(on)
  chess.put({ type: 'n', color: enemy }, on)
  const parts = chess.fen().split(' ')
  parts[1] = piece.color
  parts[3] = '-'
  const turned = new Chess(parts.join(' '), { skipValidation: true })
  const promo = piece.type === 'p' && (on[1] === '8' || on[1] === '1') ? 'q' : ''
  return !!tryMove(turned, from + on + promo)
}

export function runCheck(check: Check, boardFen: string | null, oracle: Oracle, report: Report) {
  let fen: string
  try {
    const start = check.from ? fenFrom(check.from) : (check.fen ?? boardFen)
    if (!start) return report('a check has no position')
    fen = check.after ? fenAfter(check.after, start) : start
  } catch (e) {
    return report((e as Error).message)
  }
  const chess = new Chess(fen)

  for (const [sq, want] of Object.entries(check.attackers ?? {}))
    for (const [name, color] of [
      ['white', 'w'],
      ['black', 'b'],
    ] as const) {
      const said = want[name]
      if (!said) continue
      const real = chess.attackers(sq as Square, color)
      if (!same(said, real)) report(`${name} bears on ${sq} from ${list(real)}, not ${list(said)}`)
      for (const from of real) {
        const free = canReallyTake(fen, from, sq as Square)
        if (!free && !check.pinned?.includes(from)) report(`the ${PIECE_NAMES[chess.get(from)!.type]} on ${from} is pinned, so it can't take on ${sq}`)
        if (free && check.pinned?.includes(from)) report(`the piece on ${from} is called pinned, but it can take on ${sq}`)
      }
    }
  for (const [from, said] of Object.entries(check.attacks ?? {})) {
    const real = attackedSquares(fen, from as Square)
    if (!same(said, real)) report(`${from} attacks ${list(real)}, not ${list(said)}`)
  }
  for (const [from, said] of Object.entries(check.canMove ?? {})) {
    const real = [...new Set(chess.moves({ square: from as Square, verbose: true }).map((m) => m.to as string))]
    if (!same(said, real)) report(`${from} can move to ${list(real)}, not ${list(said)}`)
  }
  for (const [sq, said] of Object.entries(check.on ?? {})) {
    const p = chess.get(sq as Square)
    const real = p ? `${p.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[p.type]}` : 'empty'
    if (said !== real) report(`${sq} holds ${real}, not ${said}`)
  }
  if (check.legalMoves !== undefined && chess.moves().length !== check.legalMoves) report(`there are ${chess.moves().length} legal moves, not ${check.legalMoves}`)
  if (check.mates) {
    const real = matingMoves(fen).map((u) => bare(playUci(fen, u)!.move.san))
    if (!same(check.mates.map(bare), real)) report(`the mates are ${list(real)}, not ${list(check.mates)}`)
  }
  if (check.state) {
    const real = chess.isCheckmate() ? 'checkmate' : chess.isStalemate() ? 'stalemate' : chess.inCheck() ? 'check' : 'quiet'
    if (real !== check.state) report(`the position is ${real}, not ${check.state}`)
  }
  if (check.material) {
    const real = { white: material(chess, 'w'), black: material(chess, 'b') }
    if (real.white !== check.material.white || real.black !== check.material.black)
      report(`material is ${real.white} to ${real.black}, not ${check.material.white} to ${check.material.black}`)
  }
  for (const [san, said] of Object.entries(check.trade ?? {})) {
    const uci = uciFor(fen, san)
    if (!uci) report(`${san} is illegal`)
    else if (tradeValue(fen, uci) !== said) report(`${san} comes to ${tradeValue(fen, uci)} points, not ${said}`)
  }

  if (check.accept || check.counts || check.keeps || check.loses || check.verdict) {
    const v = oracle.verdict(fen, check.accept?.length ?? check.counts?.keep)
    if (v) {
      if (check.accept || check.counts) unclear(v, fen, report)
      if (check.accept && !same(check.accept, v.accept)) report(moveDiff(fen, check.accept, v))
      if (check.counts && (check.counts.keep !== v.accept.length || check.counts.lose !== v.legal - v.accept.length))
        report(`${v.accept.length} moves keep it and ${v.legal - v.accept.length} don't, not ${check.counts.keep} and ${check.counts.lose}`)
      for (const san of [...(check.keeps ?? []), ...(check.loses ?? [])]) {
        const uci = uciFor(fen, san)
        const good = !!check.keeps?.includes(san)
        if (!uci) report(`${san} is illegal`)
        else if (good !== v.accept.includes(uci) || v.unclear.includes(uci)) report(`${san} ${good ? "isn't" : 'is'} within ${JUDGE.accept} of the best move`)
      }
      if (check.verdict) {
        const white = chess.turn() === 'w' ? v.best : -v.best
        const ok = check.verdict === 'level' ? Math.abs(white) <= 100 : check.verdict === 'white' ? white >= 300 : white <= -300
        if (!ok) report(`the engine gives ${white} for White, so "${check.verdict}" is wrong`)
      }
    }
  }
  for (const [san, reply] of Object.entries(check.reply ?? {})) {
    const uci = uciFor(fen, san)
    const after = uci && playUci(fen, uci)
    if (!after) {
      report(`${san} is illegal`)
      continue
    }
    const said = uciFor(after.fen, reply)
    if (!said) {
      report(`${reply} is illegal after ${san}`)
      continue
    }
    const real = oracle.replies(after.fen)
    if (real && !real.close.includes(said)) report(`the best answer to ${san} is ${playUci(after.fen, real.best)!.move.san}, not ${reply}`)
  }
}

export function unclear(v: Verdict, fen: string, report: Report) {
  if (v.unclear.length)
    report(`unclear: ${v.unclear.map((u) => playUci(fen, u)!.move.san).join(', ')} falls ${JUDGE.accept} to ${JUDGE.unclear} behind the best. Use another position`)
}

export function moveDiff(fen: string, said: string[], v: Verdict) {
  const san = (u: string) => playUci(fen, u)?.move.san ?? `${u} (illegal)`
  const extra = said.filter((u) => !v.accept.includes(u))
  const missing = v.accept.filter((u) => !said.includes(u))
  return `accepted moves are off:${extra.length ? ` drop ${extra.map(san).join(', ')}` : ''}${missing.length ? ` add ${missing.map(san).join(', ')} (${missing.join(', ')})` : ''}`
}

// ---------- The words ----------

const SAN = /\b(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][18]=[QRBN])(?:=[QRBN])?[+#]?/g
const PLACED = /(?:\b(your|their|white['’]s|black['’]s|white|black|his|her|its|the|a|an|my|another|one|no)\s+)?(?:\b(white|black|other|free|only|old|new|lone|pinned|undefended|last|far|cheapest)\s+)?\b(pawn|knight|bishop|rook|queen|king)(s?)\s+on\s+([a-h][1-8](?:(?:,\s+|,?\s+and\s+)[a-h][1-8])*)/gi

/**
 * Reads a text against the positions it's about. Every move it names has to be legal in one of
 * them, or after the moves it has already named, and every "knight on d4" has to be there.
 */
export function checkWords(text: string, fens: string[], side: Side, report: Report) {
  const plain = text.replaceAll('**', '')
  const seen = new Map(fens.map((f) => [f, f]))
  for (const [token] of plain.matchAll(SAN)) {
    // Every position it could be about, latest first. The reading whose check or mate sign fits wins.
    const found: { fen: string; sign: string }[] = []
    for (const fen of [...seen.values()].reverse())
      // A side may be named out of turn ("Black threatens Qxf7"), so both are tried.
      for (const at of [fen, turned(fen)]) {
        const uci = at && uciFor(at, token)
        if (!uci) continue
        const next = playUci(at, uci)!
        found.push({ fen: next.fen, sign: next.move.san.match(/[+#]$/)?.[0] ?? '' })
      }
    const sign = token.match(/[+#]$/)?.[0] ?? ''
    const hit = found.find((f) => f.sign === sign) ?? found.find((f) => sign === '' && f.sign === '+')
    if (hit) seen.set(hit.fen, hit.fen)
    else if (!found.length) report(`"${token}" isn't legal in any position this text is about`)
    else if (found[0].sign === '#') report(`${token} is checkmate, so write it with #`)
    else report(`${token} isn't ${sign === '#' ? 'checkmate' : 'check'}`)
  }
  const boards = [...seen.values()].map((f) => new Chess(f, { skipValidation: true }))
  for (const m of plain.matchAll(PLACED)) {
    const [whole, owner = '', extra = '', name, , where] = m
    if (/^no$/i.test(owner)) continue
    const said = `${owner} ${extra}`.toLowerCase()
    const color = /white/.test(said) ? 'w' : /black/.test(said) ? 'b' : /your|my/.test(said) ? side : /their/.test(said) ? (side === 'w' ? 'b' : 'w') : null
    for (const sq of where.match(/[a-h][1-8]/g)!) {
      const there = boards.some((b) => {
        const p = b.get(sq as Square)
        return p && PIECE_NAMES[p.type] === name.toLowerCase() && (!color || p.color === color)
      })
      if (!there) report(`"${whole}": no such piece on ${sq}`)
    }
  }
}

/** The same position with the other side to move, or null when that can't happen. */
function turned(fen: string): string | null {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  try {
    const chess = new Chess(parts.join(' '))
    const foe = chess.turn() === 'w' ? 'b' : 'w'
    const king = SQUARES.find((s) => chess.get(s)?.type === 'k' && chess.get(s)?.color === foe)
    return king && chess.attackers(king, chess.turn()).length ? null : parts.join(' ')
  } catch {
    return null
  }
}


