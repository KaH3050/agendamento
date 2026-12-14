import { describe, expect, it } from 'vitest'
import {
  addMonths,
  compareMonths,
  monthBounds,
  monthGrid,
  monthOf,
  weekDates,
} from './calendar'

describe('monthOf', () => {
  it('reads the month of a date', () => {
    expect(monthOf('2026-12-15')).toEqual({ year: 2026, month: 12 })
  })
})

describe('addMonths', () => {
  it('moves forwards and backwards across years', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
  })
})

describe('compareMonths', () => {
  it('orders months', () => {
    expect(
      compareMonths({ year: 2026, month: 12 }, { year: 2027, month: 1 }),
    ).toBeLessThan(0)
    expect(compareMonths({ year: 2027, month: 1 }, { year: 2027, month: 1 })).toBe(0)
  })
})

describe('monthBounds', () => {
  it('knows how long each month is, including leap years', () => {
    expect(monthBounds({ year: 2026, month: 12 })).toEqual({
      first: '2026-12-01',
      last: '2026-12-31',
    })
    expect(monthBounds({ year: 2028, month: 2 }).last).toBe('2028-02-29')
  })
})

describe('monthGrid', () => {
  it('starts on Sunday and pads to whole weeks', () => {
    // December 2026 starts on a Tuesday, so two empty cells come first.
    const grid = monthGrid({ year: 2026, month: 12 })
    expect(grid.slice(0, 3)).toEqual([null, null, '2026-12-01'])
    expect(grid).toHaveLength(35)
    expect(grid.filter(Boolean)).toHaveLength(31)
  })
})

describe('weekDates', () => {
  it('returns Sunday to Saturday around the date', () => {
    expect(weekDates('2026-12-16')).toEqual([
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ])
  })

  it('crosses into the next year', () => {
    expect(weekDates('2026-12-31').at(-1)).toBe('2027-01-02')
  })
})
