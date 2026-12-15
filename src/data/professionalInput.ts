import type { ProfessionalInput } from './types'

export type ProfessionalErrors = Partial<Record<'name' | 'specialty' | 'bio', string>>

export const MAX_SPECIALTY_LENGTH = 60
export const MAX_BIO_LENGTH = 160

/** Checks a professional before saving. Shared by the form and the back end. */
export function validateProfessionalInput(input: ProfessionalInput): ProfessionalErrors {
  const errors: ProfessionalErrors = {}
  const name = input.name.trim()
  if (name.length < 2) errors.name = 'Informe o nome.'
  else if (name.length > 60) errors.name = 'Use no máximo 60 caracteres.'

  if (input.specialty.trim().length > MAX_SPECIALTY_LENGTH) {
    errors.specialty = `Use no máximo ${MAX_SPECIALTY_LENGTH} caracteres.`
  }
  if (input.bio.trim().length > MAX_BIO_LENGTH) {
    errors.bio = `Use no máximo ${MAX_BIO_LENGTH} caracteres.`
  }
  return errors
}

/** Trims every text field, and joins the bio onto one paragraph. */
export function normalizeProfessionalInput(input: ProfessionalInput): ProfessionalInput {
  return {
    name: input.name.trim().replace(/\s+/g, ' '),
    specialty: input.specialty.trim().replace(/\s+/g, ' '),
    bio: input.bio.trim().replace(/\s+/g, ' '),
    active: input.active,
  }
}
