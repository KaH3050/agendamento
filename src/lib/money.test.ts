import { describe, expect, it } from 'vitest'
import { formatPriceInput, parsePrice } from './money'

describe('parsePrice', () => {
  it.each([
    ['40', 4000],
    ['40,00', 4000],
    ['40,5', 4050],
    ['0,99', 99],
    ['R$ 65,00', 6500],
    ['1.234,56', 123456],
    ['1234,56', 123456],
  ])('reads %j as %i cents', (text, cents) => {
    expect(parsePrice(text)).toBe(cents)
  })

  it.each(['', 'abc', '40.5', '40,555', '-10', '1.23,45', ','])('rejects %j', (text) => {
    expect(parsePrice(text)).toBeNull()
  })
})

describe('formatPriceInput', () => {
  it('writes cents with a comma', () => {
    expect(formatPriceInput(4000)).toBe('40,00')
    expect(formatPriceInput(4050)).toBe('40,50')
    expect(formatPriceInput(99)).toBe('0,99')
  })

  it('round-trips with parsePrice', () => {
    expect(parsePrice(formatPriceInput(123456))).toBe(123456)
  })
})
