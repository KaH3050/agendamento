import { describe, expect, it } from 'vitest'
import { describeOpenStatus } from './openStatus'
import type { WorkingHours } from './types'

const TZ = 'America/Sao_Paulo'
// Tuesday to Friday with a lunch break, Saturday mornings. Sunday and Monday closed.
const hours: WorkingHours[] = [2, 3, 4, 5].map((weekday) => ({
  weekday: weekday as WorkingHours['weekday'],
  opens: '09:00',
  closes: '19:00',
  breakStart: '12:00',
  breakEnd: '13:00',
}))
hours.push({ weekday: 6, opens: '08:00', closes: '12:30' })

/** 2026-12-15 is a Tuesday. São Paulo is UTC-3. */
const at = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`)

describe('describeOpenStatus', () => {
  it('is open, and says when the next pause starts', () => {
    expect(describeOpenStatus(hours, [], at('2026-12-15', '10:00'), TZ)).toEqual({
      isOpen: true,
      text: 'Aberto agora · pausa às 12h',
    })
  })

  it('is open after the pause, until closing time', () => {
    expect(describeOpenStatus(hours, [], at('2026-12-15', '15:00'), TZ).text).toBe(
      'Aberto agora · fecha às 19h',
    )
  })

  it('says when the pause ends', () => {
    expect(describeOpenStatus(hours, [], at('2026-12-15', '12:20'), TZ)).toEqual({
      isOpen: false,
      text: 'Em pausa · volta às 13h',
    })
  })

  it('opens later today', () => {
    expect(describeOpenStatus(hours, [], at('2026-12-15', '07:00'), TZ).text).toBe(
      'Fechado · abre hoje às 9h',
    )
  })

  it('opens tomorrow, or on a named day further on', () => {
    expect(describeOpenStatus(hours, [], at('2026-12-15', '19:00'), TZ).text).toBe(
      'Fechado · abre amanhã às 9h',
    )
    // Saturday afternoon: Sunday and Monday are closed.
    expect(describeOpenStatus(hours, [], at('2026-12-19', '14:00'), TZ).text).toBe(
      'Fechado · abre terça às 9h',
    )
  })

  it('skips blocked dates, such as a holiday', () => {
    expect(
      describeOpenStatus(hours, ['2026-12-16'], at('2026-12-15', '20:00'), TZ).text,
    ).toBe('Fechado · abre quinta às 9h')
  })

  it('is simply closed when it never opens', () => {
    expect(describeOpenStatus([], [], at('2026-12-15', '10:00'), TZ)).toEqual({
      isOpen: false,
      text: 'Fechado',
    })
  })
})
