import { validateCustomer } from '../booking/customer'
import type { SignUpInput } from '../data/types'

export type SignUpErrors = Partial<Record<keyof SignUpInput, string>>

export const MIN_PASSWORD_LENGTH = 8

/** The same rules as the booking form, plus the password. */
export function validateSignUp(values: SignUpInput): SignUpErrors {
  const errors: SignUpErrors = validateCustomer(values)
  if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
  }
  return errors
}
