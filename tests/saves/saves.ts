/** Progress as each version of the app saved it. `npm run saves` writes the file of the current version. */
import { readFileSync } from 'node:fs'
import type { State } from '../../src/lib/progress'

export type Save = { name: string; hash: string; state: State }

export const savesOf = (version: number): Save[] => JSON.parse(readFileSync(new URL(`./${version}.json`, import.meta.url), 'utf8'))

/** Fields a later version replaced on purpose. */
const REPLACED = [/^\.version$/, /^\.placement\.current\.(played|missed)\b/]

/** Everything `before` holds that `after` doesn't, by name. */
export function lost(before: unknown, after: unknown, path = ''): string[] {
  if (before && typeof before === 'object')
    return Object.entries(before).flatMap(([k, v]) => lost(v, (after as Record<string, unknown> | null | undefined)?.[k], `${path}.${k}`))
  return Object.is(before, after) || REPLACED.some((r) => r.test(path)) ? [] : [`${path}: ${before} became ${after}`]
}
