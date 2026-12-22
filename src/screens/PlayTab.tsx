/** The Play tab: Otto, the side I want, and the games so far. */
import { OPPONENT } from '../config'
import { Bar } from '../components/Bar'
import { Face } from '../components/Face'
import { Picture } from '../components/Picture'
import { Shell } from '../components/Shell'
import { dayOf, sayDay } from '../lib/dates'
import { endWords, levelNow, piecesAfter, scoreOf, sideNext, startGame } from '../lib/game'
import type { Opponent, PastGame, Progress } from '../lib/progress'
import { change, useApp } from '../lib/store'
import { go } from '../router'

const { name, window } = OPPONENT
const COLORS: { id: Opponent['color']; name: string }[] = [
  { id: 'turns', name: 'Take turns' },
  { id: 'w', name: 'White' },
  { id: 'b', name: 'Black' },
]

/** Opens the game on the board, or starts one. */
export function openGame() {
  change((s, now) => startGame(s, now))
  go({ to: 'game' })
}

export const gameLabel = (p: Progress) =>
  p.game && !p.game.over ? 'Back to your game' : `Play ${name} as ${sideNext(p) === 'w' ? 'White' : 'Black'}`

/** "You’ve won 4 of your last 10." */
export function record(games: PastGame[]) {
  const last = games.slice(-window)
  const { won, drawn } = scoreOf(last)
  if (!last.length) return { text: 'No games yet', share: 0 }
  const draws = drawn ? `, with ${drawn} draw${drawn === 1 ? '' : 's'}` : ''
  const text = last.length === 1 ? (won ? 'You won your first game' : drawn ? 'Your first game was a draw' : `${name} won your first game`) : `You’ve won ${won} of your last ${last.length}${draws}`
  return { text, share: (won + drawn / 2) / last.length }
}

/** The same in a few words, for Home. */
export function recordShort(games: PastGame[]) {
  const last = games.slice(-window)
  return `Won ${scoreOf(last).won} of your last ${last.length}`
}

export function PlayTab() {
  const { p } = useApp()
  const { text, share } = record(p.games)
  const playing = !!p.game && !p.game.over
  return (
    <Shell at="play" title="Play" main={{ label: gameLabel(p), press: openGame }}>
      <section className="card flat rival-card">
        <div className="hero">
          <Face size={72} />
          <div>
            <h2>{name}</h2>
            <p className="hero-text">Plays like a Lichess player rated about {levelNow(p)}, mistakes included.</p>
          </div>
        </div>
        <p className="rival-record">{text}</p>
        <Bar value={share} label="Your share of the last games" />
        <p className="hero-text rival-note">The level follows your results: up after a win, down after a loss. Aim to win about half.</p>
        <fieldset className="sides" disabled={playing}>
          <legend>Your side</legend>
          <div>
            {COLORS.map((c) => (
              <label key={c.id} className={p.opponent.color === c.id ? 'on' : ''}>
                <input
                  type="radio"
                  name="side"
                  checked={p.opponent.color === c.id}
                  onChange={() =>
                    change((s) => {
                      s.p.opponent.color = c.id
                    })
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      {p.games.length > 0 && <Past games={p.games} />}
      <p className="foot-note">
        No clock, no hints and no taking moves back, like a real game. {name} never resigns, so you get to practice finishing. The level is on Lichess’s rapid
        scale, which runs higher than chess.com’s.
      </p>
    </Shell>
  )
}

const RESULTS = { win: 'Won', loss: 'Lost', draw: 'Draw' }

function Past({ games }: { games: PastGame[] }) {
  const today = dayOf(new Date())
  const { won, lost, drawn } = scoreOf(games)
  return (
    <section className="sessions past">
      <h2>
        Your games <small className="num">{[`${won} won`, `${lost} lost`, drawn && `${drawn} drawn`].filter(Boolean).join(', ')}</small>
      </h2>
      <ul>
        {games
          .slice(-8)
          .reverse()
          .map((g) => (
            <li key={g.id}>
              <Picture view={{ fen: piecesAfter(g.moves), side: g.side }} />
              <span>
                <b>
                  {RESULTS[g.result]} as {g.side === 'w' ? 'White' : 'Black'}
                </b>
                <small>
                  {endWords(g.how, g.moves.length)}, {sayDay(g.day, today)}
                </small>
              </span>
              <span className="session-score num">
                <b>{g.level}</b>
                <small>{name}’s level</small>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}
