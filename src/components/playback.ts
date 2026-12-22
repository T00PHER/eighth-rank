import { useEffect, useState } from 'react'

export type Frame = { fen: string; last?: string }

/**
 * Shows positions one after another, so I see my move, then the reply. A new `key` starts over.
 * `from` skips frames I've already seen, for when the app is reopened.
 */
export function usePlayback(frames: Frame[], key: string, delay = 600): Frame & { over: boolean } {
  const [at, setAt] = useState({ key, i: 0 })
  const i = at.key === key ? Math.min(at.i, frames.length - 1) : 0
  useEffect(() => {
    if (at.key !== key) setAt({ key, i: 0 })
  }, [key, at.key])
  useEffect(() => {
    if (i >= frames.length - 1) return
    const timer = setTimeout(() => setAt({ key, i: i + 1 }), delay)
    return () => clearTimeout(timer)
  }, [key, i, frames.length, delay])
  return { ...frames[Math.max(0, i)], over: i >= frames.length - 1 }
}
