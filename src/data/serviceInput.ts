import type { ServiceInput } from './types'

export type ServiceErrors = Partial<Record<'name' | 'durationMin' | 'priceCents', string>>

export const MAX_SERVICE_PRICE_CENTS = 1_000_000 // R$ 10.000,00

/** Checks a service before saving. Shared by the form and the back end. */
export function validateServiceInput(input: ServiceInput): ServiceErrors {
  const errors: ServiceErrors = {}
  const name = input.name.trim()

  if (name.length < 2) {
    errors.name = 'Informe o nome do serviço.'
  } else if (name.length > 60) {
    errors.name = 'Use no máximo 60 caracteres.'
  }

  if (
    !Number.isInteger(input.durationMin) ||
    input.durationMin < 5 ||
    input.durationMin > 480 ||
    input.durationMin % 5 !== 0
  ) {
    errors.durationMin = 'Escolha uma duração entre 5 minutos e 8 horas.'
  }

  if (
    !Number.isInteger(input.priceCents) ||
    input.priceCents < 0 ||
    input.priceCents > MAX_SERVICE_PRICE_CENTS
  ) {
    errors.priceCents =
      'Informe um preço entre R$ 0,00 e R$ 10.000,00, por exemplo 40,00.'
  }

  return errors
}
