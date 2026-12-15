import { describe, expect, it } from 'vitest'
import { validateSignUp } from './signUp'

const valid = {
  name: 'Ana Souza',
  phone: '(11) 91234-5678',
  email: 'ana@exemplo.com',
  password: '12345678',
}

describe('validateSignUp', () => {
  it('accepts a complete account', () => {
    expect(validateSignUp(valid)).toEqual({})
  })

  it('asks for a password of at least 8 characters', () => {
    expect(validateSignUp({ ...valid, password: '1234567' })).toEqual({
      password: 'Use pelo menos 8 caracteres.',
    })
  })

  it('checks the contact details like the booking form', () => {
    const errors = validateSignUp({ ...valid, name: '', email: 'ana' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'name'])
  })
})
