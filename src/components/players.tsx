/** One player for each kind of thing I can be asked to do on the board. */
import { useMemo, useState, type ReactNode } from 'react'
import { DEPTH, GUIDED } from '../config'
import type { Guided, GuidedStep, ReplyTable, Side } from '../content/types'
import { attackedSquares, attackReason, Chess, COLOR_NAMES, nameAt, playUci, type Square } from '../lib/chess'
import { think } from '../lib/engine'
import { explainSolved, explainWrong } from '../lib/explain'
import { playoutMiss, playoutOver, playoutState } from '../lib/playout'
import type { DrillItem, PuzzleItem, Run } from '../lib/progress'
import { answerAt, judgeMove, overAfter, puzzleAt, puzzleSide } from '../lib/solve'
import { sound } from '../lib/sound'
import { Board, type Mark } from './Board'
import { useAsync } from './hooks'
import { Coach, Options, Play, Rich, type Action } from './Play'
import { usePlayback, type Frame } from './playback'

export type Runner = {
  run: Run
  /** Changes the run and saves it. `first` settles my first try, right or wrong. */
  save: (edit: (run: Run) => void, first?: boolean) => void
  /** What the button does once this one is finished. */
  next: Action
  top: ReactNode
  /** Exams and the placement test: one try, then the answer. */
  oneTry?: boolean
  /** The placement test: "I don't know" shows the answer and counts as a miss. */
  canPass?: boolean
  /** Shown under the coach once it's finished. */
  after?: ReactNode
}

const foeOf = (side: Side) => COLOR_NAMES[side === 'w' ? 'b' : 'w']
const lastMoveOf = (run: Run) => (run.last && 'move' in run.last ? run.last.move : null)
const click = (fen: string, uci: string) => sound(playUci(fen, uci)?.move.captured ? 'capture' : 'move')

// ---------- Lichess puzzles ----------

const PUZZLE_ASK: Record<string, string> = {
  hangingPiece: 'Something here isn’t protected. Win it.',
  defensiveMove: 'You’re under attack. Find the move that holds.',
  mateIn1: 'Give checkmate in one move.',
}

export function PuzzlePlayer({ item, runner, themed }: { item: PuzzleItem; runner: Runner; themed?: boolean }) {
  const { run, save, next, top, oneTry, canPass, after } = runner
  const side = puzzleSide(item)
  const at = puzzleAt(item, run.step)
  const start = puzzleAt(item).fen
  const tried = lastMoveOf(run)
  const miss = tried && (run.phase === 'wrong' || run.phase === 'shown') ? playUci(at.fen, tried) : null
  const wrong = run.phase === 'wrong' ? miss : null

  // The engine finds the opponent's best reply to a wrong move, so I see what it costs.
  const cost = useAsync(wrong ? `${item.id}/${run.step}/${tried}` : null, async () => ({
    best: await think(at.fen, DEPTH.app),
    reply: new Chess(wrong!.fen).isGameOver() ? null : await think(wrong!.fen, DEPTH.app),
  }))

  const frames: Frame[] = []
  if (run.phase === 'ask') {
    if (run.step === 0) frames.push({ fen: item.fen })
    else frames.push({ fen: puzzleAt(item, run.step - 1).fen, last: answerAt(item, run.step - 2) })
    frames.push(at)
  } else if (wrong) {
    frames.push({ fen: wrong.fen, last: tried! })
    const reply = cost.value?.reply && playUci(wrong.fen, cost.value.reply.move)
    if (reply) frames.push({ fen: reply.fen, last: cost.value!.reply!.move })
  } else if (run.phase === 'solved') {
    const end = playUci(at.fen, tried!)
    frames.push({ fen: end?.fen ?? at.fen, last: tried! })
  } else {
    // Shown: my wrong move, back again, and then the answer plays itself.
    if (miss) frames.push({ fen: miss.fen, last: tried! })
    frames.push(at)
    for (let i = run.step + 1; i < item.moves.length; i++) frames.push(puzzleAt(item, i))
  }
  const shown = usePlayback(frames, `${item.id}/${run.step}/${run.phase}/${run.misses}`, 650)

  function play(uci: string) {
    if (judgeMove(item, run.step, uci) === 'right') {
      if (overAfter(item, run.step, uci)) {
        sound('right')
        save((r) => {
          r.phase = 'solved'
          r.last = { move: uci }
        }, r1(run))
      } else {
        click(at.fen, uci)
        save((r) => {
          r.step += 2
          r.last = { move: uci }
        })
      }
      return
    }
    sound('wrong')
    save((r) => {
      r.misses++
      r.last = { move: uci }
      r.phase = oneTry || r.misses >= GUIDED.showAnswerAfter ? 'shown' : 'wrong'
    }, false)
  }

  const pass = () =>
    save((r) => {
      r.misses++
      r.last = undefined
      r.phase = 'shown'
    }, false)

  const marks: Record<string, Mark> = {}
  const answer = answerAt(item, run.step)
  if (run.phase === 'ask' && run.misses >= GUIDED.highlightAfter) marks[answer.slice(0, 2)] = 'hint'
  if (wrong && shown.over && shown.last) marks[shown.last.slice(2, 4)] = 'wrong'
  if (run.phase === 'shown' && shown.fen === miss?.fen) marks[tried!.slice(2, 4)] = 'wrong'
  if (run.phase === 'solved') marks[tried!.slice(2, 4)] = 'right'

  let coach: ReactNode
  let action: Action = next
  if (run.phase === 'ask') {
    const ask = (themed && PUZZLE_ASK[item.theme]) || 'Find the best move.'
    const text =
      run.misses >= GUIDED.highlightAfter
        ? `The ${nameAt(new Chess(at.fen), answer.slice(0, 2) as Square)} on ${answer.slice(0, 2)} is the piece to move.`
        : run.step > 0
          ? `${foeOf(side)} answered ${sanAt(item, run.step)}. Keep going.`
          : ask
    coach = <Coach head={`You’re ${COLOR_NAMES[side]}`}>{text}</Coach>
    // Off until the position is on the board, so a second tap on "Next puzzle" can't press it.
    action = canPass ? { label: 'I don’t know', press: pass, disabled: !shown.over } : { label: 'Play your move on the board' }
  } else if (run.phase === 'wrong') {
    const { value, error } = cost
    const san = wrong!.move.san
    coach = (
      <Coach verdict="wrong">
        {value
          ? explainWrong({
              fen: at.fen,
              uci: tried!,
              line: value.reply?.pv ?? [],
              best: value.best.cp,
              score: value.reply ? -value.reply.cp : 0,
              mateTask: value.best.cp > 29998,
            })
          : error
            ? `${san} lets the chance go. Look at every capture and check, then try again.`
            : `${san} isn’t it. Watch what ${foeOf(side)} does.`}
      </Coach>
    )
    action = { label: 'Try again', press: () => save((r) => (r.phase = 'ask')) }
  } else {
    const played = item.moves.slice(1, 1 + run.step)
    const text = explainSolved(start, run.phase === 'solved' ? [...played, tried!] : item.moves.slice(1))
    coach =
      run.phase === 'solved' ? (
        <Coach verdict="right" head={run.misses ? 'That’s it' : 'Right'}>
          {text}
        </Coach>
      ) : (
        <Coach verdict="wrong" head={`The move was ${sanAt(item, run.step + 1)}`}>
          {text}
        </Coach>
      )
  }

  return (
    <Play
      top={top}
      action={action}
      quiet={run.phase === 'ask'}
      board={
        <Board
          fen={shown.fen}
          side={side}
          last={shown.last}
          marks={marks}
          onMove={run.phase === 'ask' && shown.over ? play : undefined}
        />
      }
    >
      {coach}
      {run.phase !== 'ask' && run.phase !== 'wrong' && after}
    </Play>
  )
}

/** Right on the first try only if nothing went wrong before. */
const r1 = (run: Run) => run.misses === 0

/** The solution's move number `i`, in normal notation. */
function sanAt(item: PuzzleItem, i: number) {
  return playUci(puzzleAt(item, i - 1).fen, item.moves[i])?.move.san ?? ''
}

// ---------- Drills ----------

const DRILL_ASK: Record<DrillItem['drill'], (d: DrillItem) => string> = {
  attacks: (d) =>
    `Tap every square the ${nameAt(new Chess(d.fen), d.square as Square)} on ${d.square} attacks. Leave out squares held by its own side.`,
  loses: () => 'Which of these moves loses a piece?',
  trade: (d) => `${COLOR_NAMES[d.side]} plays ${playUci(d.fen, d.move!)!.move.san}. Good trade, bad trade or even?`,
  opening: () => 'Which move follows the opening rules?',
  stalemate: (d) => `${COLOR_NAMES[new Chess(d.fen).turn()]} to move. Is this stalemate?`,
}

export function DrillPlayer({ item, runner }: { item: DrillItem; runner: Runner }) {
  const { run, save, next, top, after } = runner
  const over = run.phase !== 'ask'
  const answer = useMemo(() => (item.drill === 'attacks' ? attackedSquares(item.fen, item.square as Square) : []), [item])
  const [squares, setSquares] = useState<string[]>(run.draft?.squares ?? [])
  const picked = run.last && 'option' in run.last ? run.last.option : run.draft?.option
  const tapped = run.last && 'squares' in run.last ? run.last.squares : squares
  const option = picked !== undefined ? item.options?.[picked] : undefined
  const rightAt = item.options?.findIndex((o) => o.right) ?? -1

  const marks: Record<string, Mark> = {}
  let arrows: string[] = []
  const frames: Frame[] = [{ fen: item.fen }]
  if (item.drill === 'attacks') {
    marks[item.square!] = 'ring'
    if (over) {
      for (const s of answer) marks[s] = tapped.includes(s as string) ? 'right' : 'missed'
      for (const s of tapped) if (!answer.includes(s as Square)) marks[s] = 'wrong'
    } else for (const s of tapped) marks[s] = 'picked'
  } else if (item.drill === 'trade') {
    if (!over) arrows = [item.move!]
    else {
      const played = playUci(item.fen, item.move!)
      if (played) frames.push({ fen: played.fen, last: item.move })
    }
  } else if (option?.move && !over) arrows = [option.move]
  else if (over && item.options?.[rightAt]?.move) {
    // Plays the move the question was about, then the answer to it.
    const uci = item.options[rightAt].move!
    const played = playUci(item.fen, uci)
    if (played) frames.push({ fen: played.fen, last: uci })
    const reply = item.answer?.[0] && played ? playUci(played.fen, item.answer[0]) : null
    if (reply) frames.push({ fen: reply.fen, last: item.answer![0] })
  }
  const shown = usePlayback(frames, `${item.id}/${run.phase}`, 700)

  const finish = (right: boolean, last: Run['last']) => {
    sound(right ? 'right' : 'wrong')
    save((r) => {
      r.phase = right ? 'solved' : 'shown'
      if (!right) r.misses++
      r.last = last
    }, right)
  }

  let action: Action = next
  if (!over)
    action =
      item.drill === 'attacks'
        ? {
            label: tapped.length ? `Check ${tapped.length} square${tapped.length === 1 ? '' : 's'}` : 'Tap the squares',
            disabled: !tapped.length,
            press: () =>
              finish(tapped.length === answer.length && answer.every((s) => tapped.includes(s)), { squares: tapped }),
          }
        : {
            label: 'Check my answer',
            disabled: picked === undefined,
            press: () => finish(picked === rightAt, { option: picked! }),
          }

  const toggle = (s: string) => {
    if (s === item.square) return
    const now = squares.includes(s) ? squares.filter((x) => x !== s) : [...squares, s]
    setSquares(now)
    save((r) => (r.draft = { squares: now }))
  }

  let text = item.note ?? ''
  if (over && item.drill === 'attacks') {
    const extra = tapped.find((s) => !answer.includes(s as Square))
    const missed = answer.find((s) => !tapped.includes(s))
    const chess = new Chess(item.fen)
    const own = extra && chess.get(extra as Square)?.color === chess.get(item.square as Square)?.color
    text = [
      extra && (own ? `Its own piece stands on ${extra}, so that square is guarded, not attacked.` : attackReason(item.fen, item.square as Square, extra as Square)),
      missed && `You missed ${missed}. ${attackReason(item.fen, item.square as Square, missed)}`,
    ]
      .filter(Boolean)
      .join(' ')
    if (!text) text = `The ${nameAt(chess, item.square as Square)} on ${item.square} attacks ${answer.length} square${answer.length === 1 ? '' : 's'}, and you found them all.`
  } else if (over && run.phase === 'shown' && option?.note) text = `${option.note} ${item.note ?? ''}`.trim()

  return (
    <Play
      top={top}
      action={action}
      board={
        <Board
          fen={shown.fen}
          side={item.side}
          last={shown.last}
          marks={marks}
          arrows={arrows}
          onTap={!over && item.drill === 'attacks' ? toggle : undefined}
        />
      }
    >
      {over ? (
        <Coach verdict={run.phase === 'solved' ? 'right' : 'wrong'}>{text}</Coach>
      ) : (
        <Coach head={item.drill === 'stalemate' ? undefined : `You’re ${COLOR_NAMES[item.side]}`}>{DRILL_ASK[item.drill](item)}</Coach>
      )}
      {item.options && (
        <Options
          texts={item.options.map((o) => o.text)}
          // After the answer, only the right one and mine are left. The explanation needs the room.
          order={item.options.map((_, i) => i).filter((i) => !over || i === rightAt || i === picked)}
          picked={picked}
          right={over ? rightAt : undefined}
          onPick={(i) => save((r) => (r.draft = { option: i }))}
        />
      )}
      {over && after}
    </Play>
  )
}

// ---------- Guided positions ----------

/** The board before a step: every earlier step's right move and the reply to it. */
export function fenAtStep(g: Guided, step: number) {
  let { fen } = g
  for (const s of g.steps.slice(0, step)) {
    fen = playUci(fen, s.accept[0])!.fen
    if (s.then) fen = playUci(fen, s.then)!.fen
  }
  return fen
}

const rightText = (step: GuidedStep, fen: string, uci: string) => {
  if (typeof step.right === 'string') return step.right
  const san = playUci(fen, uci)!.move.san.replace(/[+#]$/, '')
  return step.right[san] ?? Object.values(step.right)[0]
}

export function PositionPlayer({ guided, replies, runner }: { guided: Guided; replies: ReplyTable; runner: Runner }) {
  const { run, save, next, top, after } = runner
  const step = guided.steps[Math.min(run.step, guided.steps.length - 1)]
  const fen = fenAtStep(guided, run.step)
  const tried = lastMoveOf(run)
  const more = run.step < guided.steps.length - 1

  const frames: Frame[] = []
  let text = ''
  if (run.phase === 'ask') {
    if (run.step > 0) {
      const before = playUci(fenAtStep(guided, run.step - 1), guided.steps[run.step - 1].accept[0])!
      frames.push({ fen: before.fen, last: guided.steps[run.step - 1].accept[0] })
      frames.push({ fen, last: guided.steps[run.step - 1].then })
    } else frames.push({ fen })
    text = run.step === 0 ? guided.say : (step.say ?? '')
  } else if (run.phase === 'wrong') {
    const mine = playUci(fen, tried!)!
    frames.push({ fen: mine.fen, last: tried! })
    const row = replies[fen]
    const hit = row?.moves[tried!]
    const line = hit?.[1].split(' ').filter(Boolean) ?? []
    const reply = line[0] ? playUci(mine.fen, line[0]) : null
    if (reply) frames.push({ fen: reply.fen, last: line[0] })
    text =
      step.wrong?.[mine.move.san.replace(/[+#]$/, '')] ??
      explainWrong({ fen, uci: tried!, line, best: row?.best ?? 0, score: hit?.[0] ?? 0, mateTask: step.mate })
  } else {
    const uci = run.phase === 'solved' ? tried! : step.accept[0]
    if (run.phase === 'shown') frames.push({ fen })
    frames.push({ fen: playUci(fen, uci)!.fen, last: uci })
    text = rightText(step, fen, uci)
  }
  const shown = usePlayback(frames, `${guided.id}/${run.step}/${run.phase}/${run.misses}`, 750)

  function play(uci: string) {
    if (step.accept.includes(uci)) {
      sound('right')
      save((r) => {
        r.phase = 'solved'
        r.last = { move: uci }
      }, more ? undefined : r1(run))
      return
    }
    sound('wrong')
    save((r) => {
      r.misses++
      r.last = { move: uci }
      r.phase = r.misses >= GUIDED.showAnswerAfter ? 'shown' : 'wrong'
    }, false)
  }

  const from = step.accept[0].slice(0, 2)
  const marks: Record<string, Mark> = {}
  if (run.phase === 'ask' && run.step === 0) for (const m of guided.marks ?? []) marks[m] = 'ring'
  if (run.phase === 'ask' && run.misses >= GUIDED.highlightAfter) marks[from] = 'hint'
  if (run.phase === 'wrong' && shown.over && shown.last) marks[shown.last.slice(2, 4)] = 'wrong'
  if (run.phase === 'solved') marks[tried!.slice(2, 4)] = 'right'

  let action: Action = { label: 'Play your move on the board' }
  if (run.phase === 'wrong') action = { label: 'Try again', press: () => save((r) => (r.phase = 'ask')) }
  else if (run.phase !== 'ask')
    action = more
      ? {
          label: 'Keep going',
          press: () =>
            save((r) => {
              r.step++
              r.phase = 'ask'
              // Misses carry over within a position, but each move gets its own three tries.
              r.misses = r.misses ? 1 : 0
              r.last = undefined
            }),
        }
      : next

  const hint = run.phase === 'ask' && run.misses >= GUIDED.highlightAfter
  return (
    <Play
      top={top}
      action={action}
      board={
        <Board
          fen={shown.fen}
          side={guided.side}
          last={shown.last}
          marks={marks}
          arrows={run.phase === 'ask' && run.step === 0 ? guided.arrows : []}
          onMove={run.phase === 'ask' && shown.over ? play : undefined}
        />
      }
    >
      <Coach
        verdict={run.phase === 'ask' ? undefined : run.phase === 'solved' ? 'right' : 'wrong'}
        head={run.phase === 'shown' ? `The move was ${playUci(fen, step.accept[0])!.move.san}` : undefined}
      >
        <Rich text={text} />
        {hint && <p className="hint">Move the {nameAt(new Chess(fen), from as Square)} on {from}.</p>}
        {run.phase === 'shown' && <p className="hint">Saved for review. It comes back tomorrow.</p>}
      </Coach>
      {run.phase !== 'ask' && run.phase !== 'wrong' && !more && after}
    </Play>
  )
}

// ---------- Play-outs against the engine ----------

type PlayoutProps = {
  id: string
  fen: string
  side: Side
  say: string
  runner: Runner
  /** In a guided lesson I play until I win. In practice, a miss is a miss. */
  mustWin?: boolean
}

export function PlayoutPlayer({ id, fen, side, say, runner, mustWin }: PlayoutProps) {
  const { run, save, next, top, after } = runner
  const moves = run.moves ?? []
  const now = playoutState(fen, side, moves)
  const over = playoutOver(now.state)
  const won = now.state === 'mate'
  const helping = !!mustWin && run.misses >= GUIDED.highlightAfter

  // The engine defends as well as it can.
  const key = now.state === 'theirs' ? `${id}/${moves.join(' ')}` : null
  const reply = useAsync(key, async () => {
    const [line] = await Promise.all([think(now.fen, DEPTH.playout), new Promise((r) => setTimeout(r, 350))])
    save((r) => {
      const all = [...(r.moves ?? [])]
      if (all.length !== moves.length) return
      all.push(line.move)
      r.moves = all
      const end = playoutState(fen, side, all)
      if (playoutOver(end.state)) lose(r)
    }, playoutOver(playoutState(fen, side, [...moves, line.move]).state) ? false : undefined)
    return true
  })
  const help = useAsync(helping && now.state === 'mine' ? `${id}/help/${moves.join(' ')}` : null, () => think(now.fen, DEPTH.playout))

  function lose(r: Run) {
    r.misses++
    r.phase = mustWin ? 'wrong' : 'shown'
  }

  function play(uci: string) {
    const all = [...moves, uci]
    const end = playoutState(fen, side, all)
    if (end.state === 'mate') {
      sound('right')
      save((r) => {
        r.moves = all
        r.phase = 'solved'
      }, r1(run))
    } else if (playoutOver(end.state)) {
      sound('wrong')
      save((r) => {
        r.moves = all
        lose(r)
      }, false)
    } else {
      click(now.fen, uci)
      save((r) => (r.moves = all))
    }
  }

  const mine = Math.ceil(moves.length / 2)
  const marks: Record<string, Mark> = {}
  if (won) marks[now.last!.slice(2, 4)] = 'right'
  else if (over) marks[now.last!.slice(2, 4)] = 'wrong'

  let action: Action = { label: now.state === 'theirs' ? `${foeOf(side)} is thinking` : 'Play your move on the board' }
  if (reply.error)
    action = { label: 'Start this one again', press: () => save((r) => (r.moves = [])) }
  else if (run.phase === 'wrong')
    action = {
      label: 'Start this one again',
      press: () =>
        save((r) => {
          r.moves = []
          r.phase = 'ask'
        }),
    }
  else if (run.phase !== 'ask') action = next

  return (
    <Play
      top={top}
      action={action}
      board={
        <Board
          fen={now.fen}
          side={side}
          last={now.last}
          marks={marks}
          arrows={help.value ? [help.value.move.slice(0, 4)] : []}
          onMove={run.phase === 'ask' && now.state === 'mine' ? play : undefined}
        />
      }
    >
      {run.phase === 'ask' && (
        <Coach head={mine ? `Move ${mine + (now.state === 'mine' ? 1 : 0)}` : undefined}>
          {reply.error ? 'The engine stopped answering. Start this one again.' : <Rich text={say} />}
          {helping && <p className="hint">Follow the arrow this time, and watch how the king runs out of rows.</p>}
        </Coach>
      )}
      {won && <Coach verdict="right">{`Checkmate in ${mine} move${mine === 1 ? '' : 's'}. The king is in check and every square around it is covered.`}</Coach>}
      {over && !won && (
        <Coach verdict="wrong" head={now.state === 'stalemate' ? 'Stalemate' : 'Not won'}>
          {playoutMiss(now.state)}
        </Coach>
      )}
      {run.phase !== 'ask' && run.phase !== 'wrong' && after}
    </Play>
  )
}

export const PLAYOUT_SAY = {
  queen: 'Give checkmate with the king and queen. Stalemate counts as a miss, so leave the king a square until the end.',
  rooks: 'Give checkmate with the two rooks. Take the king’s rows away one at a time.',
}

