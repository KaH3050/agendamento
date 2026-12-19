import type { Goal } from './types'

/** The same limits as the check constraints on the goals table. */
export function isValidGoal({ kind, target }: Goal): boolean {
  return (
    (kind === 'revenue' || kind === 'visits') &&
    Number.isInteger(target) &&
    target >= 1 &&
    target <= 100_000_000
  )
}
