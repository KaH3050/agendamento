import { describe, expect, it } from 'vitest'
import {
  formatDateRange,
  formatDuration,
  formatLongDate,
  formatMonth,
  formatPhone,
  formatPrice,
  formatShortDay,
  pluralize,
} from './format'

describe('formatPrice', () => {
  it('formats cents as Brazilian reais', () => {
    // Intl puts a non-breaking space after "R$".
    expect(formatPrice(4000)).toBe('R$ 40,00')
    expect(formatPrice(6550)).toBe('R$ 65,50')
  })
})

describe('formatShortDay', () => {
  it('says near days in words and the others in a few characters', () => {
    expect(formatShortDay('2026-12-31', '2026-12-31')).toBe('hoje')
    expect(formatShortDay('2027-01-01', '2026-12-31')).toBe('amanhã')
    expect(formatShortDay('2026-12-21', '2026-12-19')).toBe('seg, 21/12')
  })
})

describe('formatDuration', () => {
  it('uses minutes and hours', () => {
    expect(formatDuration(30)).toBe('30 min')
    expect(formatDuration(60)).toBe('1 h')
    expect(formatDuration(90)).toBe('1 h 30 min')
  })
})

describe('formatLongDate', () => {
  it('writes the weekday and the date in Portuguese', () => {
    expect(formatLongDate('2026-12-15')).toBe('terça-feira, 15 de dezembro')
  })
})

describe('formatMonth', () => {
  it('writes the month and year with a capital letter', () => {
    expect(formatMonth(2026, 12)).toBe('Dezembro de 2026')
  })
})

describe('formatDateRange', () => {
  it('writes the month once when both dates share it', () => {
    expect(formatDateRange('2026-12-13', '2026-12-19')).toBe('13 a 19 de dezembro')
  })

  it('writes both months across a month boundary', () => {
    expect(formatDateRange('2026-12-27', '2027-01-02')).toBe(
      '27 de dezembro a 2 de janeiro',
    )
  })
})

describe('pluralize', () => {
  it('picks the right form', () => {
    expect(pluralize(1, 'agendamento', 'agendamentos')).toBe('1 agendamento')
    expect(pluralize(0, 'agendamento', 'agendamentos')).toBe('0 agendamentos')
  })
})

describe('formatPhone', () => {
  it('formats mobile and landline numbers', () => {
    expect(formatPhone('11912345678')).toBe('(11) 91234-5678')
    expect(formatPhone('1131234567')).toBe('(11) 3123-4567')
    expect(formatPhone('123')).toBe('123')
  })
})
