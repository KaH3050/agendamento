import type { Customer } from '../data/types'

export type CustomerErrors = Partial<Record<keyof Customer, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Keeps only the digits of a Brazilian phone number and drops a +55 prefix. */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const hasCountryCode =
    digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
  return hasCountryCode ? digits.slice(2) : digits
}

/** Returns a message for each invalid field. An empty object means the form is valid. */
export function validateCustomer(values: Customer): CustomerErrors {
  const errors: CustomerErrors = {}

  if (values.name.trim().length < 2) {
    errors.name = 'Informe seu nome.'
  }

  const digits = phoneDigits(values.phone)
  if (digits.length === 0) {
    errors.phone = 'Informe seu telefone.'
  } else if (digits.length !== 10 && digits.length !== 11) {
    errors.phone = 'Informe o telefone com DDD, por exemplo (11) 91234-5678.'
  }

  const email = values.email.trim()
  if (email.length === 0) {
    errors.email = 'Informe seu e-mail.'
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Confira o e-mail, por exemplo nome@exemplo.com.'
  }

  return errors
}

/** Cleans the values before they are saved. */
export function normalizeCustomer(values: Customer): Customer {
  return {
    name: values.name.trim().replace(/\s+/g, ' '),
    phone: phoneDigits(values.phone),
    email: values.email.trim().toLowerCase(),
  }
}
