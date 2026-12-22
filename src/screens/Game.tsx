/** A game against Otto. Every move is saved, so closing the app loses nothing. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { OPPONENT } from '../config'
import { Board, type Mark } from '../components/Board'
import { Face } from '../components/Face'
import { Coach, Play, TopBar, type Action } from '../components/Play'
import { balance, Chess, COLOR_NAMES } from '../lib/chess'
import { endWords, leaveGame, playMove, resign, sideNext, startGame, tableOf } from '../lib/game'
import { reply } from '../lib/opponent/otto'
import type { Game, GameOver } from '../lib/progress'
import { sound } from '../lib/sound'
import { change, getState, useApp } from '../lib/store'
import { go } from '../router'

const { name } = OPPONENT

export function GameScreen() {
  const { p } = useApp()
  return <OneGame key={p.game!.id} game={p.game!} />
}

function OneGame({ game }: { game: Game }) {
  const table = useMemo(() => tableOf(game), [game.moves.length, game.side])
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(0)
  const [trouble, setTrouble] = useState(false)
  const theirs = !game.over && !table.mine

  useEffect(() => {
    if (!theirs) return
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const began = Date.now()
    setTrouble(false)
    reply(game).then(
      ({ uci, wait }) => {
        timer = setTimeout(
          () => {
            if (!live) return
            change((s, now) => playMove(s, uci, now))
            const { game: now } = getState().p
            sound(now?.over?.how === 'checkmate' ? 'wrong' : isCapture(table.fen, uci) ? 'capture' : 'move')
          },
          Math.max(0, wait - (Date.now() - began)),
        )
      },
      () => live && setTrouble(true),
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [theirs, game.moves.length, failed])

  function play(uci: string) {
    change((s, now) => playMove(s, uci, now))
    const { over } = getState().p.game!
    sound(over?.result === 'win' ? 'promote' : isCapture(table.fen, uci) ? 'capture' : 'move')
  }

  const checked = new Chess(table.fen)
  const inCheck = checked.isCheck()
  const marks: Record<string, Mark> = {}
  if (inCheck) marks[checked.findPiece({ type: 'k', color: checked.turn() })[0]] = 'ring'
  const last = game.moves[game.moves.length - 1]
  const leave = () => {
    change((s) => leaveGame(s))
    go({ to: 'play' })
  }

  const action: Action = game.over
    ? {
        label: `Play again as ${COLOR_NAMES[sideNext(getState().p)]}`,
        press: () =>
          change((s, now) => {
            leaveGame(s)
            startGame(s, now)
          }),
      }
    : trouble
      ? { label: 'Try again', press: () => setFailed((n) => n + 1) }
      : { label: theirs ? `${name} is thinking` : inCheck ? 'You’re in check. Your move' : 'Your move' }

  return (
    <Play
      top={
        <TopBar title={`You’re ${COLOR_NAMES[game.side]}`} onClose={leave} closeLabel="Close and go to the Play tab" count={game.moves.length ? `${Math.ceil(game.moves.length / 2)}` : ''} />
      }
      board={<Board fen={table.fen} side={game.side} last={last} marks={marks} onMove={table.mine && !game.over ? play : undefined} />}
      action={action}
    >
      {game.over ? (
        <Result over={game.over} moves={game.moves.length} />
      ) : (
        <div className="rival">
          <Face size={44} />
          <p>
            <b>{name}</b>
            <small>Level {game.level}</small>
          </p>
          <Points fen={table.fen} side={game.side} />
        </div>
      )}
      {trouble && <Coach verdict="wrong" head="The engine stopped">{name} couldn’t answer. Your game is saved, so press the button and it goes on.</Coach>}
      <Moves sans={table.history.map((m) => m.san)} />
      {!game.over &&
        (asking ? (
          <p className="resign">
            Give up this game?
            <button className="link" onClick={() => change((s, now) => resign(s, now))}>
              Resign
            </button>
            <button className="link" onClick={() => setAsking(false)}>
              Keep playing
            </button>
          </p>
        ) : (
          <p className="resign">
            <button className="link" onClick={() => setAsking(true)}>
              Resign
            </button>
          </p>
        ))}
    </Play>
  )
}

const isCapture = (fen: string, uci: string) => {
  const c = new Chess(fen)
  return !!c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).captured
}

/** Who's ahead, counted in points: the prices from lesson 4. */
function Points({ fen, side }: { fen: string; side: Game['side'] }) {
  const ahead = balance(fen, side)
  return (
    <p className="points num">
      <b>{ahead > 0 ? `+${ahead}` : ahead < 0 ? `−${-ahead}` : 'Even'}</b>
      <small>{ahead > 0 ? 'You’re ahead' : ahead < 0 ? 'You’re behind' : 'in points'}</small>
    </p>
  )
}

/** The moves so far. The newest one stays in view. */
function Moves({ sans }: { sans: string[] }) {
  const end = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // Braces on purpose: newer browsers return a promise here, and React would try to call it.
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [sans.length])
  if (!sans.length) return null
  const pairs = Array.from({ length: Math.ceil(sans.length / 2) }, (_, i) => sans.slice(i * 2, i * 2 + 2))
  return (
    <ol className="moves num" aria-label="Moves">
      {pairs.map((pair, i) => (
        <li key={i} ref={i === pairs.length - 1 ? end : undefined}>
          <span>{i + 1}.</span>
          {pair.map((san, k) => (
            <b key={k} className={i * 2 + k === sans.length - 1 ? 'now' : ''}>
              {san}
            </b>
          ))}
        </li>
      ))}
    </ol>
  )
}

const HEADS = { win: 'You won', loss: `${name} won`, draw: 'Draw' }

function Result({ over, moves }: { over: GameOver; moves: number }) {
  const { before, after } = over
  const next =
    after > before
      ? `${name} moves up from ${before} to ${after} for the next game.`
      : after < before
        ? `${name} comes down from ${before} to ${after} for the next game.`
        : `${name} stays at ${after}.`
  return (
    <div className="result" data-result={over.result}>
      <Face size={56} />
      <Coach head={HEADS[over.result]}>
        {endWords(over.how, moves)}. {next}
      </Coach>
    </div>
  )
}
