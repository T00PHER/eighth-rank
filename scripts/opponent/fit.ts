/**
 * Finds the weights that make the model's choices match people's choices as well as possible
 * (maximum likelihood), for every level at once.
 *
 * For a model of this kind the best fit has a useful property: averaged over the games it was
 * fitted to, it hangs pieces, takes free ones, castles and misses mates exactly as often as the
 * people in those games did.
 */
import { COUNT, SPOTS, type Look } from '../../src/lib/opponent/features'
import { blend, type Model } from '../../src/lib/opponent/model'
import { LEVELS, PRIOR } from './prior'

/** Examples packed into flat arrays: only the numbers that aren't zero. */
export class Data {
  private index: number[] = []
  private value: number[] = []
  private moveEnd: number[] = []
  private spot: number[] = []
  private moves: number[] = []
  private chosen: number[] = []
  private rating: number[] = []
  packed!: {
    index: Uint8Array
    value: Float32Array
    moveEnd: Uint32Array
    spot: Int16Array
    /** The first move of each example. */
    start: Uint32Array
    chosen: Uint16Array
    rating: Float32Array
  }

  add(looks: Look[], chosen: number, rating: number) {
    for (const { x, spot } of looks) {
      for (let k = 0; k < COUNT; k++)
        if (x[k]) {
          this.index.push(k)
          this.value.push(x[k])
        }
      this.moveEnd.push(this.index.length)
      this.spot.push(spot)
    }
    this.moves.push(looks.length)
    this.chosen.push(chosen)
    this.rating.push(rating)
  }

  get size() {
    return this.moves.length
  }

  pack() {
    const start = new Uint32Array(this.moves.length + 1)
    this.moves.forEach((n, i) => (start[i + 1] = start[i] + n))
    this.packed = {
      index: Uint8Array.from(this.index),
      value: Float32Array.from(this.value),
      moveEnd: Uint32Array.from(this.moveEnd),
      spot: Int16Array.from(this.spot),
      start,
      chosen: Uint16Array.from(this.chosen),
      rating: Float32Array.from(this.rating),
    }
    this.index = []
    this.value = []
    this.moveEnd = []
    this.spot = []
    return this
  }
}

const LEVEL_COUNT = LEVELS.length
/** All weights in one row: every level's features, then the spots. */
export const SIZE = LEVEL_COUNT * COUNT + SPOTS

/** Pull toward the starting weights, and toward the level next door, so thin data can't run wild. */
const PULL = { prior: 0.5, neighbor: 4, spots: 3 }

/** The average surprise per move and its slope. Lower is better. */
export function loss(data: Data, w: Float64Array, slope?: Float64Array): number {
  const d = data.packed
  slope?.fill(0)
  let total = 0
  const own = new Float64Array(COUNT)
  for (let e = 0; e < data.size; e++) {
    const mix = blend(LEVELS, d.rating[e])
    own.fill(0)
    for (const [l, share] of mix) for (let k = 0; k < COUNT; k++) own[k] += share * w[l * COUNT + k]
    const from = d.start[e]
    const to = d.start[e + 1]
    let top = -Infinity
    const scores = new Float64Array(to - from)
    for (let m = from; m < to; m++) {
      let s = d.spot[m] < 0 ? 0 : w[LEVEL_COUNT * COUNT + d.spot[m]]
      for (let i = m ? d.moveEnd[m - 1] : 0; i < d.moveEnd[m]; i++) s += d.value[i] * own[d.index[i]]
      scores[m - from] = s
      if (s > top) top = s
    }
    let sum = 0
    for (let j = 0; j < scores.length; j++) sum += scores[j] = Math.exp(scores[j] - top)
    total -= Math.log(scores[d.chosen[e]] / sum)
    if (!slope) continue
    for (let j = 0; j < scores.length; j++) {
      const off = scores[j] / sum - (j === d.chosen[e] ? 1 : 0)
      if (Math.abs(off) < 1e-7) continue
      const m = from + j
      if (d.spot[m] >= 0) slope[LEVEL_COUNT * COUNT + d.spot[m]] += off
      for (let i = m ? d.moveEnd[m - 1] : 0; i < d.moveEnd[m]; i++)
        for (const [l, share] of mix) slope[l * COUNT + d.index[i]] += off * share * d.value[i]
    }
  }
  return total
}

/** The loss plus the pulls. */
function goal(data: Data, w: Float64Array, slope: Float64Array): number {
  let f = loss(data, w, slope)
  for (let l = 0; l < LEVEL_COUNT; l++)
    for (let k = 0; k < COUNT; k++) {
      const i = l * COUNT + k
      const off = w[i] - PRIOR[l][k]
      f += PULL.prior * off * off
      slope[i] += 2 * PULL.prior * off
      if (l) {
        const step = off - (w[i - COUNT] - PRIOR[l - 1][k])
        f += PULL.neighbor * step * step
        slope[i] += 2 * PULL.neighbor * step
        slope[i - COUNT] -= 2 * PULL.neighbor * step
      }
    }
  for (let i = LEVEL_COUNT * COUNT; i < SIZE; i++) {
    f += PULL.spots * w[i] * w[i]
    slope[i] += 2 * PULL.spots * w[i]
  }
  return f
}

export const startWeights = () => {
  const w = new Float64Array(SIZE)
  PRIOR.forEach((row, l) => row.forEach((v, k) => (w[l * COUNT + k] = v)))
  return w
}

const dot = (a: Float64Array, b: Float64Array) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/** L-BFGS: walks downhill, remembering the last few steps to guess the shape of the valley. */
export function fit(data: Data, rounds = 150, say?: (round: number, loss: number) => void): Float64Array {
  let w = startWeights()
  let slope = new Float64Array(SIZE)
  let f = goal(data, w, slope)
  const steps: { s: Float64Array; y: Float64Array; r: number }[] = []
  for (let round = 0; round < rounds; round++) {
    const q = slope.slice()
    const a: number[] = []
    for (let i = steps.length - 1; i >= 0; i--) {
      a[i] = steps[i].r * dot(steps[i].s, q)
      for (let k = 0; k < SIZE; k++) q[k] -= a[i] * steps[i].y[k]
    }
    const last = steps[steps.length - 1]
    const scale = last ? 1 / (last.r * dot(last.y, last.y)) : 1 / Math.max(1, Math.sqrt(dot(slope, slope)))
    for (let k = 0; k < SIZE; k++) q[k] *= scale
    for (let i = 0; i < steps.length; i++) {
      const b = steps[i].r * dot(steps[i].y, q)
      for (let k = 0; k < SIZE; k++) q[k] += (a[i] - b) * steps[i].s[k]
    }
    const down = dot(slope, q)
    let step = 1
    let next = w
    let nextSlope = slope
    let nf = f
    for (let tries = 0; tries < 25; tries++, step /= 2) {
      next = w.map((v, k) => v - step * q[k])
      nextSlope = new Float64Array(SIZE)
      nf = goal(data, next, nextSlope)
      if (nf <= f - 1e-4 * step * down) break
    }
    if (!(nf < f)) break
    const s = next.map((v, k) => v - w[k])
    const y = nextSlope.map((v, k) => v - slope[k])
    const sy = dot(s, y)
    if (sy > 1e-10) steps.push({ s, y, r: 1 / sy })
    if (steps.length > 12) steps.shift()
    const gain = f - nf
    w = next
    slope = nextSlope
    f = nf
    say?.(round, f / data.size)
    if (gain < 1e-6 * f) break
  }
  return w
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function toModel(w: Float64Array, features: readonly string[], source: string): Model {
  return {
    source,
    levels: LEVELS,
    features: [...features],
    weights: LEVELS.map((_, l) => Array.from(w.subarray(l * COUNT, (l + 1) * COUNT), round)),
    spots: Array.from(w.subarray(LEVEL_COUNT * COUNT), round),
  }
}
