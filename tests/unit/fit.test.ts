/**
 * The fitting itself, without real games: a made-up player with known habits picks moves, and the
 * fit has to find those habits again from the picks alone.
 */
import { expect, test } from 'vitest'
import { Data, fit, loss, startWeights, toModel } from '../../scripts/opponent/fit'
import { COUNT, FEATURES, SPOTS, type Look } from '../../src/lib/opponent/features'
import { chancesOf, weightsAt } from '../../src/lib/opponent/model'
import { seeded } from '../../src/lib/random'

test('the fit finds a made-up player’s habits from their moves alone', async () => {
  const rng = seeded(11)
  /** Twenty moves to choose from, each with a few features set. */
  const choices = (): Look[] =>
    Array.from({ length: 20 }, () => {
      const x = new Float64Array(COUNT)
      for (let k = 0; k < COUNT; k++) if (rng() < 0.2) x[k] = rng()
      return { uci: '', x, spot: Math.floor(rng() * SPOTS) } as unknown as Look
    })
  // The habits: the starting weights, pushed around at random, the same way for all levels.
  const truth = toModel(startWeights(), FEATURES, 'test')
  const push = Array.from({ length: COUNT }, () => (rng() - 0.5) * 4)
  truth.weights = truth.weights.map((row) => row.map((v, k) => v + push[k]))
  const draw = (chances: number[]) => {
    let left = rng()
    return Math.max(0, chances.findIndex((c) => (left -= c) < 0))
  }
  const data = new Data()
  const fresh = new Data()
  for (let i = 0; i < 6000; i++) {
    const looks = choices()
    const rating = 700 + rng() * 1300
    const chosen = draw(chancesOf(looks, weightsAt(truth, rating), truth.spots))
    ;(i % 6 ? data : fresh).add(looks, chosen, rating)
  }
  data.pack()
  fresh.pack()

  const found = await fit(data)
  const start = loss(fresh, startWeights()) / fresh.size
  const best = loss(fresh, Float64Array.from([...truth.weights.flat(), ...truth.spots])) / fresh.size
  const fitted = loss(fresh, found) / fresh.size
  // On moves it never saw, it closes nearly all of the gap to the made-up player's own habits.
  expect(fitted).toBeLessThan(start)
  expect((fitted - best) / (start - best)).toBeLessThan(0.15)
}, 60_000)
