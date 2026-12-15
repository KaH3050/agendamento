import type { ProfessionalInput } from './types'

export type ProfessionalErrors = Partial<Record<'name', string>>

/** Checks a professional before saving. Shared by the form and the back end. */
export function validateProfessionalInput(input: ProfessionalInput): ProfessionalErrors {
  const name = input.name.trim()
  if (name.length < 2) return { name: 'Informe o nome.' }
  if (name.length > 60) return { name: 'Use no máximo 60 caracteres.' }
  return {}
}
