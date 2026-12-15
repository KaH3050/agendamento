import { describe, expect, it } from 'vitest'
import { describeNotice, formatMinutesSpan, isValidBookingRules } from './bookingRules'

describe('isValidBookingRules', () => {
  it('accepts the values the panel offers', () => {
    expect(isValidBookingRules({ minNoticeMin: 0, bufferMin: 0 })).toBe(true)
    expect(isValidBookingRules({ minNoticeMin: 24 * 60, bufferMin: 10 })).toBe(true)
  })

  it('refuses anything else, so the back end never trusts the form', () => {
    expect(isValidBookingRules({ minNoticeMin: 45, bufferMin: 0 })).toBe(false)
    expect(isValidBookingRules({ minNoticeMin: 0, bufferMin: -5 })).toBe(false)
    expect(isValidBookingRules({ minNoticeMin: 0, bufferMin: 7.5 })).toBe(false)
    expect(isValidBookingRules({ minNoticeMin: '60', bufferMin: 0 } as never)).toBe(false)
  })
})

describe('formatMinutesSpan', () => {
  it('uses the biggest unit that reads naturally', () => {
    expect(formatMinutesSpan(10)).toBe('10 minutos')
    expect(formatMinutesSpan(60)).toBe('1 hora')
    expect(formatMinutesSpan(120)).toBe('2 horas')
    expect(formatMinutesSpan(24 * 60)).toBe('1 dia')
    expect(formatMinutesSpan(48 * 60)).toBe('2 dias')
  })
})

describe('describeNotice', () => {
  it('says nothing when there is no notice', () => {
    expect(describeNotice(0)).toBeNull()
  })

  it('tells the customer how early to book', () => {
    expect(describeNotice(120)).toBe('Agende com pelo menos 2 horas de antecedência.')
    expect(describeNotice(24 * 60)).toBe('Agende com pelo menos 1 dia de antecedência.')
  })
})
