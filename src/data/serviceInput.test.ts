import { describe, expect, it } from 'vitest'
import { validateServiceInput } from './serviceInput'

const valid = { name: 'Corte', durationMin: 30, priceCents: 4000, active: true }

describe('validateServiceInput', () => {
  it('accepts a valid service, including a free one', () => {
    expect(validateServiceInput(valid)).toEqual({})
    expect(validateServiceInput({ ...valid, priceCents: 0 })).toEqual({})
  })

  it.each([
    ['an empty name', { name: '  ' }, 'name'],
    ['a very long name', { name: 'x'.repeat(61) }, 'name'],
    ['a zero duration', { durationMin: 0 }, 'durationMin'],
    ['a duration off the 5-minute grid', { durationMin: 33 }, 'durationMin'],
    ['a duration over 8 hours', { durationMin: 485 }, 'durationMin'],
    ['a negative price', { priceCents: -100 }, 'priceCents'],
    ['a fractional price', { priceCents: 40.5 }, 'priceCents'],
    ['a price that is not a number', { priceCents: Number.NaN }, 'priceCents'],
  ])('rejects %s', (_, change, field) => {
    expect(validateServiceInput({ ...valid, ...change })).toHaveProperty(field)
  })
})
