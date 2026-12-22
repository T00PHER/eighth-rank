/** Compares the model with people on games it has never seen. */
import { FEATURES, type Feature, type Look } from '../../src/lib/opponent/features'
import { chancesOf, weightsAt, type Model } from '../../src/lib/opponent/model'

const AT = Object.fromEntries(FEATURES.map((f, i) => [f, i])) as Record<Feature, number>
const v = (l: Look, f: Feature) => l.x[AT[f]]

/** Things worth counting. `when` picks the positions it can happen in, `is` the moves that do it. */
const HABITS: { name: string; when?: (all: Look[]) => boolean; is: (l: Look) => boolean }[] = [
  { name: 'blunders (20+ points of winning chances)', is: (l) => v(l, 'lossDeep') >= 0.2 },
  { name: 'leaves a piece to be won for nothing', is: (l) => v(l, 'movedHangs') >= 0.99 || v(l, 'othersHangNew') >= 0.99 },
  { name: 'takes a free piece when there is one', when: (all) => all.some((l) => v(l, 'captureFree') && v(l, 'captureGain') >= 0.99), is: (l) => !!v(l, 'captureFree') && v(l, 'captureGain') >= 0.99 },
  { name: 'gives checkmate when it can', when: (all) => all.some((l) => v(l, 'mates')), is: (l) => !!v(l, 'mates') },
  { name: 'allows checkmate in one when it can be stopped', when: (all) => all.some((l) => v(l, 'allowsMate1')) && !all.every((l) => v(l, 'allowsMate1')), is: (l) => !!v(l, 'allowsMate1') },
  { name: 'castles when it can', when: (all) => all.some((l) => v(l, 'castles')), is: (l) => !!v(l, 'castles') },
  { name: 'takes back when it can', when: (all) => all.some((l) => v(l, 'recapture')), is: (l) => !!v(l, 'recapture') },
  { name: 'gives a check when it can', when: (all) => all.some((l) => v(l, 'check')), is: (l) => !!v(l, 'check') },
]

export type Test = { rating: number; looks: Look[]; chosen: number }

export function report(model: Model, tests: Test[], bands: [from: number, to: number][]) {
  const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}` : '-').padStart(6)
  const out: string[] = []
  for (const [from, to] of bands) {
    const here = tests.filter((t) => t.rating >= from && t.rating < to)
    if (!here.length) continue
    let same = 0
    let same3 = 0
    let engine = 0
    let surprise = 0
    let even = 0
    const lost = { people: 0, model: 0 }
    const counts = HABITS.map(() => ({ n: 0, people: 0, model: 0 }))
    for (const t of here) {
      const p = chancesOf(t.looks, weightsAt(model, t.rating), model.spots)
      const order = p.map((_, i) => i).sort((a, b) => p[b] - p[a])
      if (order[0] === t.chosen) same++
      if (order.slice(0, 3).includes(t.chosen)) same3++
      if (v(t.looks[t.chosen], 'best')) engine++
      surprise -= Math.log(p[t.chosen])
      even += Math.log(t.looks.length)
      lost.people += v(t.looks[t.chosen], 'lossDeep')
      t.looks.forEach((l, i) => (lost.model += p[i] * v(l, 'lossDeep')))
      HABITS.forEach((h, k) => {
        if (h.when && !h.when(t.looks)) return
        counts[k].n++
        if (h.is(t.looks[t.chosen])) counts[k].people++
        t.looks.forEach((l, i) => h.is(l) && (counts[k].model += p[i]))
      })
    }
    const n = here.length
    out.push(
      `\n${from} to ${to - 1}: ${n} moves from games the model never saw`,
      `  its first guess is the move played ${pct(same, n)}%   in its first three ${pct(same3, n)}%   (the engine's best move ${pct(engine, n)}%)`,
      `  surprise per move ${(surprise / n).toFixed(3)}, against ${(even / n).toFixed(3)} for a random mover`,
      `  ${'winning chances lost per move'.padEnd(50)} people ${pct(lost.people, n)}   model ${pct(lost.model, n)}`,
      ...counts.map((c, k) => `  ${HABITS[k].name.padEnd(50)} people ${pct(c.people, c.n)}   model ${pct(c.model, c.n)}   (${c.n})`),
    )
  }
  return out.join('\n')
}
