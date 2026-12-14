import { describe, expect, it } from 'vitest'
import type { WorkingHours } from './types'
import { validateWorkingHours } from './workingHours'

const tuesday: WorkingHours = {
  weekday: 2,
  opens: '09:00',
  closes: '19:00',
  breakStart: '12:00',
  breakEnd: '13:00',
}

describe('validateWorkingHours', () => {
  it('accepts valid hours, with or without a break', () => {
    expect(
      validateWorkingHours([tuesday, { weekday: 6, opens: '08:00', closes: '17:00' }]),
    ).toEqual({})
  })

  it('accepts a week with no open days', () => {
    expect(validateWorkingHours([])).toEqual({})
  })

  it.each([
    ['closing before opening', { closes: '08:00' }],
    ['closing at the opening time', { closes: '09:00' }],
    ['a missing time', { opens: '' }],
    ['a malformed time', { opens: '9h' }],
    ['a break with only a start', { breakEnd: undefined }],
    ['a break that ends before it starts', { breakStart: '13:00', breakEnd: '12:00' }],
    ['a break outside working hours', { breakStart: '18:30', breakEnd: '19:30' }],
    ['a break that starts at opening time', { breakStart: '09:00', breakEnd: '10:00' }],
  ])('flags %s', (_, change) => {
    expect(validateWorkingHours([{ ...tuesday, ...change }])[2]).toBeDefined()
  })

  it('flags the same weekday twice', () => {
    expect(validateWorkingHours([tuesday, tuesday])[2]).toBeDefined()
  })

  it('throws on a weekday that does not exist', () => {
    expect(() => validateWorkingHours([{ ...tuesday, weekday: 7 as never }])).toThrow()
  })
})
