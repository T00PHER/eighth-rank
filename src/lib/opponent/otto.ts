/** The opponent in the app: loads the model once, then answers one position at a time. */
import { OPPONENT } from '../../config'
import { Chess, tryMove } from '../chess'
import { survey } from '../engine'
import { dice, tableOf } from '../game'
import type { Game } from '../progress'
import type { Rng } from '../random'
import { fromBook, pick, type Book, type Model } from './model'

let files: Promise<[Model, Book]> | null = null

async function read<T>(name: string): Promise<T> {
  const res = await fetch(new URL(`opponent/${name}.json`, document.baseURI))
  if (!res.ok) throw new Error(`The opponent’s ${name} file didn’t load.`)
  return res.json() as Promise<T>
}

function load() {
  files ??= Promise.all([read<Model>('model'), read<Book>('openings')])
  // A failed load isn't remembered, so trying again can work.
  files.catch(() => (files = null))
  return files
}

/** What the opponent learned from, for the About screen. */
export const opponentSource = async () => (await load())[0].source

const between = ([low, high]: number[], rng: Rng) => (low + (high - low) * rng() ** 1.6) * 1000

/** The opponent's move, and how long to wait before playing it. */
export async function reply(game: Pick<Game, 'id' | 'side' | 'level' | 'moves'>): Promise<{ uci: string; wait: number }> {
  const { fen, history } = tableOf(game)
  const rng = dice(game)
  const [model, book] = await load()
  const known = fromBook(book, fen, game.level, rng)
  if (known && tryMove(new Chess(fen), known)) return { uci: known, wait: between(OPPONENT.pause.book, rng) }
  const seen = await survey(fen)
  const uci = pick(model, fen, history.slice(-2), seen, game.level, rng, game.moves.length)
  const last = history[history.length - 1]
  const quick = seen.length < 4 || (!!last?.captured && uci.slice(2, 4) === last.to)
  return { uci, wait: between(quick ? OPPONENT.pause.quick : OPPONENT.pause.normal, rng) }
}
