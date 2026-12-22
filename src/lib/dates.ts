/** Days are written YYYY-MM-DD in my own time zone, so a day ends at my midnight. */
export const dayOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export const addDays = (day: string, n: number) => {
  const d = noon(day)
  d.setDate(d.getDate() + n)
  return dayOf(d)
}

export const daysBetween = (from: string, to: string) => Math.round((noon(to).getTime() - noon(from).getTime()) / 86400000)

/** "today", "yesterday", "last week", or "14 December". */
export function sayDay(day: string, today: string) {
  const gap = daysBetween(day, today)
  if (gap <= 0) return 'today'
  if (gap === 1) return 'yesterday'
  if (gap >= 7 && gap < 14) return 'last week'
  return noon(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
}

export const shortDay = (day: string) => noon(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
