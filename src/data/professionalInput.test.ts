import { describe, expect, it } from 'vitest'
import {
  MAX_BIO_LENGTH,
  normalizeProfessionalInput,
  validateProfessionalInput,
} from './professionalInput'

const valid = { name: 'Ana Lima', specialty: '', bio: '', active: true }

describe('validateProfessionalInput', () => {
  it('accepts an empty specialty and bio, since both are optional', () => {
    expect(validateProfessionalInput(valid)).toEqual({})
  })

  it('reports every field with a problem at once', () => {
    const errors = validateProfessionalInput({
      ...valid,
      name: 'A',
      specialty: 'x'.repeat(61),
      bio: 'x'.repeat(MAX_BIO_LENGTH + 1),
    })
    expect(Object.keys(errors)).toEqual(['name', 'specialty', 'bio'])
  })

  it('counts the bio after trimming the edges', () => {
    const bio = `  ${'x'.repeat(MAX_BIO_LENGTH)}  `
    expect(validateProfessionalInput({ ...valid, bio })).toEqual({})
  })
})

describe('normalizeProfessionalInput', () => {
  it('trims fields and joins the bio onto one line', () => {
    expect(
      normalizeProfessionalInput({
        name: '  Ana   Lima ',
        specialty: ' Dentista ',
        bio: 'Atende com calma.\n\nGosta de explicar.',
        active: false,
      }),
    ).toEqual({
      name: 'Ana Lima',
      specialty: 'Dentista',
      bio: 'Atende com calma. Gosta de explicar.',
      active: false,
    })
  })
})
