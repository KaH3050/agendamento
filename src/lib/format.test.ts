import { describe, expect, it } from 'vitest'
import { formatDuration, formatLongDate, formatMonth, formatPrice } from './format'

describe('formatPrice', () => {
  it('formats cents as Brazilian reais', () => {
    // Intl puts a non-breaking space after "R$".
    expect(formatPrice(4000)).toBe('R$ 40,00')
    expect(formatPrice(6550)).toBe('R$ 65,50')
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
