/** The full-screen promotion: my old piece steps onto the eighth square and turns into the new one. */
import { useEffect, useState } from 'react'
import { RANKS } from '../config'
import { writtenLessons } from '../content/catalog'
import { useEnter, useReducedMotion } from '../components/hooks'
import { Piece } from '../components/Piece'
import { nextRank, rankIndex, rankInfo } from '../lib/path'
import { sound } from '../lib/sound'
import { change, useApp } from '../lib/store'
import { go } from '../router'

type Step = 'start' | 'climb' | 'turn' | 'done'

export function PromotionScreen() {
  const { p } = useApp()
  const still = useReducedMotion()
  const to = p.promotion!
  const from = RANKS[Math.max(0, rankIndex(to) - 1)].id
  const [step, setStep] = useState<Step>(still ? 'done' : 'start')
  useEffect(() => {
    if (still) {
      sound('promote')
      return
    }
    const timers = [
      setTimeout(() => setStep('climb'), 500),
      setTimeout(() => setStep('turn'), 1500),
      setTimeout(() => {
        setStep('done')
        sound('promote')
      }, 1850),
    ]
    return () => timers.forEach(clearTimeout)
  }, [still])

  const close = () => {
    change((x) => {
      x.p.promotion = null
    })
    go({ to: 'learn' })
  }
  useEnter(step === 'done' ? close : undefined)
  const next = nextRank(to)
  const written = writtenLessons(to).length > 0
  return (
    <main className={`promotion ${step}`}>
      <div className="promotion-column" aria-hidden="true">
        {[8, 7, 6, 5].map((n) => (
          <span key={n} className={`cell ${n % 2 ? 'dark' : 'light'}`}>
            <span className="cell-number num">{n}</span>
          </span>
        ))}
        <span className="promotion-piece">
          <Piece rank={step === 'done' ? to : from} size="100%" tone={step === 'done' ? 'forest' : 'white'} />
        </span>
      </div>
      <div className="promotion-text">
        <p>Eighth rank reached</p>
        <h1>You’re a {rankInfo(to).name}</h1>
        <p>
          {to === 'king' ? (
            'A real 2200. Nothing in this app could give you that. You earned it over the board.'
          ) : written ? (
            `${rankInfo(to).columns * 7} lessons ahead, and the ${next!.name} mark is ${next!.id === 'king' ? 'a real 2200' : next!.min}.`
          ) : (
            <>
              The {rankInfo(to).name} lessons are next. They aren’t written yet: export your progress, then run <code>/next-lessons</code> in Claude Code.
            </>
          )}
        </p>
        <button className="btn" onClick={close} disabled={step !== 'done'} data-main>
          See my new column
        </button>
      </div>
    </main>
  )
}
