import { describe, expect, it } from 'vitest'
import { formatHour, hoursOn, summarizeHours } from './hoursSummary'
import type { WorkingHours } from './types'

const weekday = {
  opens: '09:00',
  closes: '19:00',
  breakStart: '12:00',
  breakEnd: '13:00',
}
const demo: WorkingHours[] = [
  { weekday: 2, ...weekday },
  { weekday: 3, ...weekday },
  { weekday: 4, ...weekday },
  { weekday: 5, ...weekday },
  { weekday: 6, opens: '08:00', closes: '17:00' },
]

describe('formatHour', () => {
  it('drops zero minutes', () => {
    expect(formatHour('09:00')).toBe('9h')
    expect(formatHour('09:30')).toBe('9h30')
    expect(formatHour('00:05')).toBe('0h05')
  })
})

describe('summarizeHours', () => {
  it('joins consecutive days with the same hours', () => {
    expect(summarizeHours(demo)).toEqual([
      { days: 'Terça a sexta', hours: '9h às 19h, pausa das 12h às 13h' },
      { days: 'Sábado', hours: '8h às 17h' },
    ])
  })

  it('says "e" for two days and keeps gaps apart', () => {
    const hours: WorkingHours[] = [
      { weekday: 1, opens: '10:00', closes: '18:00' },
      { weekday: 2, opens: '10:00', closes: '18:00' },
      { weekday: 4, opens: '10:00', closes: '18:00' },
    ]
    expect(summarizeHours(hours).map((line) => line.days)).toEqual([
      'Segunda e terça',
      'Quinta',
    ])
  })

  it('returns nothing when the business never opens', () => {
    expect(summarizeHours([])).toEqual([])
  })
})

describe('hoursOn', () => {
  it('gives the hours of an open day and null for closed or blocked days', () => {
    expect(hoursOn('2026-12-15', demo, [])).toBe('9h às 19h')
    expect(hoursOn('2026-12-14', demo, [])).toBeNull() // Monday
    expect(hoursOn('2026-12-15', demo, ['2026-12-15'])).toBeNull()
  })
})
