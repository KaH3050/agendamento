import type { DateString } from '../scheduling/types'

const LOCALE = 'pt-BR'

const priceFormat = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'BRL' })

export function formatPrice(cents: number): string {
  return priceFormat.format(cents / 100)
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** Noon UTC keeps the calendar date the same whatever time zone formats it. */
function dateAtNoonUtc(date: DateString): Date {
  return new Date(`${date}T12:00:00Z`)
}

/** "terça-feira, 15 de dezembro" */
export function formatLongDate(date: DateString): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dateAtNoonUtc(date))
}

/** "Dezembro de 2026" */
export function formatMonth(year: number, month: number): string {
  const label = new Intl.DateTimeFormat(LOCALE, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, 15)))
  return label.charAt(0).toUpperCase() + label.slice(1)
}
