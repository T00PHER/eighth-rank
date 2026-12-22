import { useEffect, useState, useSyncExternalStore } from 'react'

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')

export const useReducedMotion = () =>
  useSyncExternalStore(
    (tell) => {
      query?.addEventListener('change', tell)
      return () => query?.removeEventListener('change', tell)
    },
    () => query?.matches ?? false,
  )

/** Runs async work for the current `key` and ignores answers that arrive too late. */
export function useAsync<T>(key: string | null, work: () => Promise<T>): { value?: T; error?: Error } {
  const [done, setDone] = useState<{ key: string; value?: T; error?: Error } | null>(null)
  useEffect(() => {
    if (key === null) return
    let live = true
    work().then(
      (value) => live && setDone({ key, value }),
      (error: Error) => live && setDone({ key, error }),
    )
    return () => {
      live = false
    }
  }, [key])
  return done && done.key === key ? done : {}
}

/** Enter presses the main button on the Mac, unless something else has the focus. */
export function useEnter(press: (() => void) | undefined) {
  useEffect(() => {
    if (!press) return
    const on = (e: globalThis.KeyboardEvent) => {
      const el = document.activeElement
      const busy = el && el !== document.body && !el.classList.contains('board')
      if (e.key === 'Enter' && !busy && !e.repeat) press()
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [press])
}
