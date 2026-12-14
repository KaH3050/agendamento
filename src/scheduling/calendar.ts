import { addDays, weekdayOf } from './time'
import type { DateString } from './types'

export interface Month {
  year: number
  /** 1 = January, 12 = December. */
  month: number
}

export function monthOf(date: DateString): Month {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) }
}

export function addMonths({ year, month }: Month, count: number): Month {
  const index = year * 12 + (month - 1) + count
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function compareMonths(a: Month, b: Month): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month)
}

/** First and last calendar date of a month. */
export function monthBounds({ year, month }: Month): {
  first: DateString
  last: DateString
} {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  return { first: `${prefix}-01`, last: `${prefix}-${String(lastDay).padStart(2, '0')}` }
}

/**
 * The days of a month laid out in weeks that start on Sunday, as Brazilian
 * calendars do. Empty cells before the 1st and after the last day are null.
 */
export function monthGrid({ year, month }: Month): (DateString | null)[] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prefix = `${year}-${String(month).padStart(2, '0')}`

  const cells: (DateString | null)[] = Array(firstWeekday).fill(null)
  for (let day = 1; day <= dayCount; day++) {
    cells.push(`${prefix}-${String(day).padStart(2, '0')}`)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

/** The seven dates of the week (Sunday to Saturday) that contains a date. */
export function weekDates(date: DateString): DateString[] {
  const start = addDays(date, -weekdayOf(date))
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}
