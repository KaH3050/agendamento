import { addDays } from '../scheduling/time'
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

/** "15 de dezembro" */
export function formatDayMonth(date: DateString): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(dateAtNoonUtc(date))
}

/** "13 a 19 de dezembro", or "28 de dezembro a 3 de janeiro" across months. */
export function formatDateRange(first: DateString, last: DateString): string {
  const sameMonth = first.slice(0, 7) === last.slice(0, 7)
  const start = sameMonth ? String(Number(first.slice(8))) : formatDayMonth(first)
  return `${start} a ${formatDayMonth(last)}`
}

/** "1 agendamento", "3 agendamentos" */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** "11912345678" → "(11) 91234-5678". Anything else is shown as it is. */
export function formatPhone(digits: string): string {
  const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digits)
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : digits
}

/** "ter." → "Ter", the short weekday used in the week overview. */
export function formatWeekday(date: DateString): string {
  const label = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'short' })
    .format(dateAtNoonUtc(date))
    .replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** "hoje", "amanhã" or the full date, for a day near `today`. */
export function formatDayWord(date: DateString, today: DateString): string {
  if (date === today) return 'hoje'
  if (date === addDays(today, 1)) return 'amanhã'
  return formatLongDate(date)
}

/** "hoje", "amanhã" or "seg, 21/12", where there is little room. */
export function formatShortDay(date: DateString, today: DateString): string {
  if (date === today || date === addDays(today, 1)) return formatDayWord(date, today)
  const [, month, day] = date.split('-')
  return `${formatWeekday(date).toLowerCase()}, ${day}/${month}`
}
