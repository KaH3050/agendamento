import { describe, expect, it } from 'vitest'
import { formatMinutes, parseTime, weekdayOf, zonedTimeToUtc } from './time'

describe('parseTime', () => {
  it('converts HH:MM to minutes since midnight', () => {
    expect(parseTime('00:00')).toBe(0)
    expect(parseTime('09:30')).toBe(570)
    expect(parseTime('23:59')).toBe(1439)
  })

  it('accepts 24:00 as the end of the day', () => {
    expect(parseTime('24:00')).toBe(1440)
  })

  it.each(['9:30', '25:00', '12:60', 'abc', ''])('rejects %j', (value) => {
    expect(() => parseTime(value)).toThrow()
  })
})

describe('formatMinutes', () => {
  it('converts minutes since midnight to HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00')
    expect(formatMinutes(570)).toBe('09:30')
  })
})

describe('weekdayOf', () => {
  it('returns the weekday of a calendar date', () => {
    expect(weekdayOf('2026-12-13')).toBe(0) // Sunday
    expect(weekdayOf('2026-12-14')).toBe(1) // Monday
    expect(weekdayOf('2026-12-19')).toBe(6) // Saturday
  })

  it.each(['2026-13-01', '2026-02-30', '14/12/2026'])('rejects %j', (value) => {
    expect(() => weekdayOf(value)).toThrow()
  })
})

describe('zonedTimeToUtc', () => {
  it('converts a wall-clock time in São Paulo (UTC-3) to an instant', () => {
    const result = zonedTimeToUtc('2026-12-15', parseTime('09:00'), 'America/Sao_Paulo')
    expect(result.toISOString()).toBe('2026-12-15T12:00:00.000Z')
  })

  it('handles daylight saving time (New York, winter vs summer)', () => {
    const winter = zonedTimeToUtc('2026-01-15', parseTime('09:00'), 'America/New_York')
    const summer = zonedTimeToUtc('2026-07-15', parseTime('09:00'), 'America/New_York')
    expect(winter.toISOString()).toBe('2026-01-15T14:00:00.000Z')
    expect(summer.toISOString()).toBe('2026-07-15T13:00:00.000Z')
  })

  it('handles a time that crosses midnight in UTC', () => {
    const result = zonedTimeToUtc('2026-12-15', parseTime('22:30'), 'America/Sao_Paulo')
    expect(result.toISOString()).toBe('2026-12-16T01:30:00.000Z')
  })
})
