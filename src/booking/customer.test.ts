import { describe, expect, it } from 'vitest'
import { normalizeCustomer, phoneDigits, validateCustomer } from './customer'

const valid = { name: 'Ana Souza', phone: '(11) 91234-5678', email: 'ana@exemplo.com' }

describe('validateCustomer', () => {
  it('accepts valid details', () => {
    expect(validateCustomer(valid)).toEqual({})
  })

  it('requires every field', () => {
    expect(Object.keys(validateCustomer({ name: ' ', phone: '', email: '' }))).toEqual([
      'name',
      'phone',
      'email',
    ])
  })

  it.each(['1234', '119123456789', 'abc'])('rejects the phone %j', (phone) => {
    expect(validateCustomer({ ...valid, phone }).phone).toBeDefined()
  })

  it.each(['(11) 3123-4567', '+55 11 91234-5678', '11912345678'])(
    'accepts the phone %j',
    (phone) => {
      expect(validateCustomer({ ...valid, phone }).phone).toBeUndefined()
    },
  )

  it.each(['ana', 'ana@', 'ana@exemplo', 'ana @exemplo.com'])(
    'rejects the e-mail %j',
    (email) => {
      expect(validateCustomer({ ...valid, email }).email).toBeDefined()
    },
  )
})

describe('phoneDigits', () => {
  it('drops formatting and the country code', () => {
    expect(phoneDigits('+55 (11) 91234-5678')).toBe('11912345678')
  })
})

describe('normalizeCustomer', () => {
  it('trims and tidies the values', () => {
    expect(
      normalizeCustomer({
        name: '  Ana   Souza ',
        phone: '(11) 91234-5678',
        email: ' Ana@Exemplo.com ',
      }),
    ).toEqual({ name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' })
  })
})
