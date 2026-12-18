import type { TeamSlot } from './team'
import { addDays } from './time'
import type { DateString } from './types'

/** The first day with free times, and the first few of them. */
export interface NextFree {
  date: DateString
  slots: TeamSlot[]
}

/**
 * Looks day by day, from `from` to `until`, for the first one with free
 * times. `slotsOn` works out a day's times; null means none in that period.
 */
export function findNextFree(
  slotsOn: (day: DateString) => TeamSlot[],
  from: DateString,
  until: DateString,
): NextFree | null {
  for (let day = from; day <= until; day = addDays(day, 1)) {
    const slots = slotsOn(day)
    if (slots.length > 0) return { date: day, slots: slots.slice(0, 3) }
  }
  return null
}
