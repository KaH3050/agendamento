import type { Contact, Customer } from '../data/types'

export type CustomerErrors = Partial<Record<keyof Customer, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Keeps only the digits of a Brazilian phone number and drops a +55 prefix. */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const hasCountryCode =
    digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
  return hasCountryCode ? digits.slice(2) : digits
}

/** Returns what is wrong with the address, or undefined when it looks right. */
export function validateEmail(value: string): string | undefined {
  const email = value.trim()
  if (email.length === 0) return 'Informe seu e-mail.'
  if (!EMAIL_PATTERN.test(email)) return 'Confira o e-mail, por exemplo nome@exemplo.com.'
  return undefined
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

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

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

/** The same checks when the owner types the details: the e-mail is optional. */
export function validateContact(values: Contact): CustomerErrors {
  const errors: CustomerErrors = {}
  if (values.name.trim().length < 2) errors.name = 'Informe o nome do cliente.'

  const digits = phoneDigits(values.phone)
  if (digits.length !== 10 && digits.length !== 11) {
    errors.phone = 'Informe o telefone com DDD, por exemplo (11) 91234-5678.'
  }

  const emailError = values.email?.trim() ? validateEmail(values.email) : undefined
  if (emailError) errors.email = emailError
  return errors
}

export function normalizeContact({ email = '', ...rest }: Contact): Contact {
  const { email: cleanEmail, ...contact } = normalizeCustomer({ ...rest, email })
  return cleanEmail ? { ...contact, email: cleanEmail } : contact
}
